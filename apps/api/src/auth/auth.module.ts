import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
  forwardRef,
} from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { AuthGuard } from '@nestjs/passport';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { Role, SellerApplicationStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventBus } from '../extensions/event-bus';
import { HookBus } from '../extensions/hook-bus';
import { MailerModule, MailerService } from '../mailer/mailer.module';
import { AuditService } from './audit.service';
import { AuthorizationService } from './authorization.service';
import { FeatureFlagsService } from './feature-flags.service';
import { RateLimitService } from './rate-limit.service';
import { permissionsForRole } from './rbac';

const ACCESS_TTL = process.env.JWT_ACCESS_TTL || '2h';
const REFRESH_DAYS = Number(process.env.JWT_REFRESH_DAYS || 14);
const BCRYPT_ROUNDS = 12;
const MAX_FAILED = 8;
const LOCK_MINUTES = 30;

export function hashToken(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}

export function newRawToken(bytes = 32) {
  return randomBytes(bytes).toString('hex');
}

function clientIp(req: { ip?: string; headers?: Record<string, string | string[] | undefined> }) {
  const xf = req.headers?.['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length) return xf.split(',')[0].trim();
  return req.ip || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET || 'dev-secret-change-me',
    });
  }

  async validate(payload: { sub: string; sid?: string }) {
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException();
    if (user.status !== UserStatus.active) throw new UnauthorizedException('Account is not active');
    if (payload.sid) {
      const session = await this.prisma.session.findUnique({ where: { id: payload.sid } });
      if (!session || session.revokedAt) {
        throw new UnauthorizedException('Session revoked');
      }
      if (session.refreshExpiresAt && session.refreshExpiresAt < new Date()) {
        throw new UnauthorizedException('Session expired');
      }
      void this.prisma.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
        .catch(() => null);
    }
    return user;
  }
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly events: EventBus,
    private readonly hooks: HookBus,
    private readonly mailer: MailerService,
    private readonly audit: AuditService,
    private readonly rateLimit: RateLimitService,
  ) {}

  async register(
    input: {
      email: string;
      password: string;
      name?: string;
      intent?: 'customer' | 'seller';
      storeName?: string;
      storeSlug?: string;
      description?: string;
      country?: string;
      website?: string;
    },
    meta?: { ip?: string | null },
  ) {
    const email = input.email.trim().toLowerCase();
    if (!email || !input.password) throw new BadRequestException('email and password required');
    if (input.password.length < 8) throw new BadRequestException('password must be at least 8 characters');
    this.rateLimit.consume(`register:${meta?.ip || 'na'}:${email}`, 5, 60 * 60 * 1000);

    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException('email already registered');

    await this.hooks.run('beforeLogin', { email, mode: 'register' });
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const intent = input.intent === 'seller' ? 'seller' : 'customer';

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        name: input.name || email.split('@')[0],
        role: Role.customer,
        status: UserStatus.active,
        passwordChangedAt: new Date(),
      },
    });

    await this.issueEmailVerifyToken(user.id, email);
    await this.events.emit('UserCreated', { userId: user.id, email, intent });
    await this.audit.log({
      actorUserId: user.id,
      action: 'user.register',
      entityType: 'User',
      entityId: user.id,
      meta: { intent },
      ip: meta?.ip,
    });

    let application = null;
    if (intent === 'seller') {
      application = await this.createSellerApplication(user.id, {
        storeName: input.storeName || `${user.name}'s Store`,
        storeSlug: input.storeSlug,
        description: input.description,
        country: input.country,
        website: input.website,
      });
    }

    const session = await this.createSession(user.id, meta);
    return {
      ...session,
      user: this.publicUser(user),
      application,
      workspaces: [],
      requiresEmailVerification: true,
    };
  }

  async createSellerApplication(
    userId: string,
    input: {
      storeName: string;
      storeSlug?: string;
      description?: string;
      country?: string;
      website?: string;
    },
  ) {
    const pending = await this.prisma.sellerApplication.findFirst({
      where: { userId, status: SellerApplicationStatus.pending },
    });
    if (pending) throw new BadRequestException('You already have a pending seller application');

    const approved = await this.prisma.sellerApplication.findFirst({
      where: { userId, status: SellerApplicationStatus.approved },
    });
    if (approved?.workspaceId) {
      throw new BadRequestException('You already have an approved seller workspace');
    }

    const storeName = String(input.storeName || '').trim();
    if (!storeName) throw new BadRequestException('storeName required');

    let storeSlug =
      (input.storeSlug || storeName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || null;
    if (storeSlug) {
      const taken = await this.prisma.workspace.findUnique({ where: { slug: storeSlug } });
      if (taken) storeSlug = `${storeSlug}-${randomBytes(2).toString('hex')}`;
    }

    const app = await this.prisma.sellerApplication.create({
      data: {
        userId,
        storeName,
        storeSlug,
        description: input.description || null,
        country: input.country || null,
        website: input.website || null,
        status: SellerApplicationStatus.pending,
      },
    });
    await this.audit.log({
      actorUserId: userId,
      action: 'seller_application.submit',
      entityType: 'SellerApplication',
      entityId: app.id,
      meta: { storeName },
    });
    return app;
  }

  async login(
    input: { email?: string; password: string; login?: string },
    meta?: { ip?: string | null; userAgent?: string | null },
  ) {
    const identifier = String(input.login || input.email || '')
      .trim()
      .toLowerCase();
    if (!identifier || !input.password) {
      throw new BadRequestException('email (or admin name) and password required');
    }
    this.rateLimit.consume(`login:${meta?.ip || 'na'}:${identifier}`, 20, 15 * 60 * 1000);

    await this.hooks.run('beforeLogin', { email: identifier, mode: 'login' });

    let user = await this.prisma.user.findUnique({ where: { email: identifier } });
    if (!user) {
      const byName = await this.prisma.user.findMany({
        where: { name: { equals: identifier, mode: 'insensitive' } },
        take: 2,
      });
      if (byName.length === 1) user = byName[0];
    }
    if (!user?.passwordHash) throw new UnauthorizedException('Invalid credentials');

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to failed logins');
    }
    if (user.status === UserStatus.suspended) throw new ForbiddenException('Account suspended');
    if (user.status === UserStatus.disabled) throw new ForbiddenException('Account disabled');

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      const failed = user.failedLoginCount + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: failed,
          lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null,
        },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    user = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    await this.hooks.run('afterLogin', { userId: user.id });
    const session = await this.createSession(user.id, meta);
    await this.audit.log({
      actorUserId: user.id,
      action: 'user.login',
      entityType: 'User',
      entityId: user.id,
      ip: meta?.ip,
    });

    return {
      ...session,
      user: this.publicUser(user),
      ...(await this.sessionExtras(user.id)),
    };
  }

  async refresh(refreshToken: string, meta?: { ip?: string | null; userAgent?: string | null }) {
    if (!refreshToken) throw new BadRequestException('refreshToken required');
    const hash = hashToken(refreshToken);
    const session = await this.prisma.session.findFirst({
      where: { refreshTokenHash: hash, revokedAt: null },
      include: { user: true },
    });
    if (!session || !session.refreshExpiresAt || session.refreshExpiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (session.user.status !== UserStatus.active) throw new ForbiddenException('Account is not active');

    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    const next = await this.createSession(session.userId, meta);
    return {
      ...next,
      user: this.publicUser(session.user),
      ...(await this.sessionExtras(session.userId)),
    };
  }

  async logout(userId: string, sessionId?: string) {
    if (sessionId) {
      await this.prisma.session.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true };
  }

  async listSessions(userId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
    });
    return { sessions: rows };
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.prisma.session.updateMany({
      where: { id: sessionId, userId },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      actorUserId: userId,
      action: 'session.revoke',
      entityType: 'Session',
      entityId: sessionId,
    });
    return { ok: true };
  }

  async requestPasswordReset(emailRaw: string, meta?: { ip?: string | null }) {
    const email = emailRaw.trim().toLowerCase();
    if (!email) throw new BadRequestException('email required');
    this.rateLimit.consume(`pwreset:${meta?.ip || 'na'}:${email}`, 5, 60 * 60 * 1000);
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Always succeed to avoid account enumeration
    if (!user?.email) return { ok: true };
    const raw = newRawToken(32);
    await this.prisma.authToken.create({
      data: {
        userId: user.id,
        purpose: 'password_reset',
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    const base = process.env.PUBLIC_WEB_URL || process.env.STOREFRONT_URL || '';
    const link = `${base.replace(/\/$/, '')}/reset-password?token=${raw}`;
    await this.mailer.send({
      to: user.email,
      subject: 'Reset your NeoStore password',
      text: `Reset your password: ${link}\nThis link expires in 1 hour.`,
      html: `<p>Reset your password:</p><p><a href="${link}">${link}</a></p><p>This link expires in 1 hour.</p>`,
    });
    await this.audit.log({
      actorUserId: user.id,
      action: 'user.password_reset_request',
      entityType: 'User',
      entityId: user.id,
      ip: meta?.ip,
    });
    return { ok: true };
  }

  async resetPassword(token: string, password: string) {
    if (!token || !password) throw new BadRequestException('token and password required');
    if (password.length < 8) throw new BadRequestException('password must be at least 8 characters');
    const row = await this.prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.purpose !== 'password_reset' || row.usedAt || row.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired token');
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: row.userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.authToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.session.updateMany({
        where: { userId: row.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      actorUserId: row.userId,
      action: 'user.password_reset',
      entityType: 'User',
      entityId: row.userId,
    });
    return { ok: true };
  }

  async requestEmailVerification(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.email) throw new BadRequestException('No email on account');
    if (user.emailVerifiedAt) return { ok: true, alreadyVerified: true };
    await this.issueEmailVerifyToken(user.id, user.email);
    return { ok: true };
  }

  async verifyEmail(token: string) {
    if (!token) throw new BadRequestException('token required');
    const row = await this.prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.purpose !== 'email_verify' || row.usedAt || row.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired token');
    }
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: row.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.authToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    ]);
    await this.audit.log({
      actorUserId: row.userId,
      action: 'user.email_verified',
      entityType: 'User',
      entityId: row.userId,
    });
    return { ok: true };
  }

  async changePassword(userId: string, currentPassword: string, nextPassword: string) {
    if (!currentPassword || !nextPassword) throw new BadRequestException('currentPassword and nextPassword required');
    if (nextPassword.length < 8) throw new BadRequestException('password must be at least 8 characters');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash) throw new BadRequestException('Password login is not enabled for this account');
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Current password is incorrect');
    const passwordHash = await bcrypt.hash(nextPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    });
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      actorUserId: userId,
      action: 'user.password_change',
      entityType: 'User',
      entityId: userId,
    });
    return { ok: true };
  }

  async telegramLogin(
    input: {
      telegramId?: string;
      username?: string;
      name?: string;
      initData?: string;
    },
    meta?: { ip?: string | null; userAgent?: string | null },
  ) {
    this.rateLimit.consume(`tglogin:${meta?.ip || 'na'}`, 30, 15 * 60 * 1000);
    let telegramId = String(input.telegramId || '').trim();
    let username = input.username;
    let name = input.name;

    if (input.initData) {
      const verified = this.verifyTelegramWebApp(input.initData);
      telegramId = String(verified.id);
      username = verified.username || username;
      name = [verified.first_name, verified.last_name].filter(Boolean).join(' ') || name;
    } else if (process.env.NODE_ENV === 'production' || process.env.TELEGRAM_ALLOW_UNSIGNED !== '1') {
      throw new BadRequestException('Telegram initData required');
    }
    if (!telegramId) throw new BadRequestException('telegramId or initData required');

    let user = await this.prisma.user.findUnique({ where: { telegramId } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          telegramId,
          name: name || username || `tg_${telegramId}`,
          role: Role.customer,
          status: UserStatus.active,
          emailVerifiedAt: new Date(),
        },
      });
      await this.events.emit('UserCreated', { userId: user.id, telegramId });
    }
    if (user.status !== UserStatus.active) throw new ForbiddenException('Account is not active');
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const session = await this.createSession(user.id, meta);
    return {
      ...session,
      user: this.publicUser(user),
      ...(await this.sessionExtras(user.id)),
    };
  }

  verifyTelegramWebApp(initData: string, botTokenOverride?: string) {
    const botToken = botTokenOverride || process.env.TELEGRAM_BOT_TOKEN || '';
    if (!botToken) throw new BadRequestException('TELEGRAM_BOT_TOKEN not configured');
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) throw new UnauthorizedException('Invalid Telegram initData');
    params.delete('hash');
    const dataCheck = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculated = createHmac('sha256', secret).update(dataCheck).digest('hex');
    const a = Buffer.from(calculated, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Telegram auth failed');
    }
    const authDate = Number(params.get('auth_date') || 0);
    if (!authDate || Date.now() / 1000 - authDate > 86400) {
      throw new UnauthorizedException('Telegram auth expired');
    }
    const userRaw = params.get('user');
    if (!userRaw) throw new UnauthorizedException('Missing Telegram user');
    return JSON.parse(userRaw) as {
      id: number | string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
  }

  async loginOrRegisterGoogle(
    input: { googleSub: string; email: string; name?: string; intent?: 'customer' | 'seller' },
    meta?: { ip?: string | null; userAgent?: string | null },
  ) {
    const email = input.email.trim().toLowerCase();
    let user = await this.prisma.user.findFirst({
      where: { OR: [{ googleSub: input.googleSub }, { email }] },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          googleSub: input.googleSub,
          name: input.name || email.split('@')[0],
          role: Role.customer,
          status: UserStatus.active,
          emailVerifiedAt: new Date(),
        },
      });
      await this.events.emit('UserCreated', { userId: user.id, email });
    } else {
      if (user.status !== UserStatus.active) throw new ForbiddenException('Account is not active');
      if (!user.googleSub || !user.emailVerifiedAt) {
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            googleSub: user.googleSub || input.googleSub,
            emailVerifiedAt: user.emailVerifiedAt || new Date(),
          },
        });
      }
    }

    if (input.intent === 'seller') {
      const membership = await this.prisma.workspaceMember.findFirst({ where: { userId: user.id } });
      if (!membership) {
        const pending = await this.prisma.sellerApplication.findFirst({
          where: { userId: user.id, status: SellerApplicationStatus.pending },
        });
        if (!pending) {
          await this.createSellerApplication(user.id, {
            storeName: `${user.name || 'Seller'}'s Store`,
          });
        }
      }
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const session = await this.createSession(user.id, meta);
    return {
      ...session,
      user: this.publicUser(user),
      ...(await this.sessionExtras(user.id)),
    };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return {
      user: this.publicUser(user),
      ...(await this.sessionExtras(userId)),
    };
  }

  async mySellerApplication(userId: string) {
    const app = await this.prisma.sellerApplication.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return { application: app };
  }

  private async issueEmailVerifyToken(userId: string, email: string) {
    const raw = newRawToken(32);
    await this.prisma.authToken.create({
      data: {
        userId,
        purpose: 'email_verify',
        tokenHash: hashToken(raw),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    const base = process.env.PUBLIC_WEB_URL || process.env.STOREFRONT_URL || '';
    const link = `${base.replace(/\/$/, '')}/verify-email?token=${raw}`;
    await this.mailer.send({
      to: email,
      subject: 'Verify your NeoStore email',
      text: `Verify your email: ${link}`,
      html: `<p>Verify your email:</p><p><a href="${link}">${link}</a></p>`,
    });
  }

  private async createSession(
    userId: string,
    meta?: { ip?: string | null; userAgent?: string | null },
  ) {
    const refreshRaw = newRawToken(48);
    const accessSid = randomBytes(12).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const refreshExpiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
    const session = await this.prisma.session.create({
      data: {
        id: accessSid,
        userId,
        tokenHash: hashToken(accessSid),
        refreshTokenHash: hashToken(refreshRaw),
        expiresAt: refreshExpiresAt,
        refreshExpiresAt,
        ip: meta?.ip || null,
        userAgent: meta?.userAgent || null,
      },
    });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const accessToken = await this.jwt.signAsync(
      { sub: userId, role: user.role, sid: session.id },
      { expiresIn: ACCESS_TTL as any },
    );
    return {
      token: accessToken,
      accessToken,
      refreshToken: refreshRaw,
      sessionId: session.id,
      expiresIn: ACCESS_TTL,
    };
  }

  private async sessionExtras(userId: string) {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: { userId },
      include: { workspace: { include: { store: true } } },
    });
    const application = await this.prisma.sellerApplication.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return {
      workspaces: memberships.map((m) => ({
        ...m.workspace,
        membershipRole: m.role,
      })),
      application,
      permissions: permissionsForRole(user.role),
    };
  }

  publicUser(user: {
    id: string;
    email: string | null;
    name: string | null;
    role: Role;
    status: UserStatus;
    telegramId: string | null;
    emailVerifiedAt: Date | null;
    googleSub?: string | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      telegramId: user.telegramId,
      emailVerified: Boolean(user.emailVerifiedAt),
      hasGoogle: Boolean(user.googleSub),
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(
    @Body()
    body: {
      email: string;
      password: string;
      name?: string;
      intent?: 'customer' | 'seller';
      storeName?: string;
      storeSlug?: string;
      description?: string;
      country?: string;
      website?: string;
      workspaceName?: string;
    },
    @Req() req: any,
  ) {
    return this.auth.register(
      {
        ...body,
        storeName: body.storeName || body.workspaceName,
      },
      { ip: clientIp(req) },
    );
  }

  @Post('login')
  login(@Body() body: { email?: string; password: string; login?: string }, @Req() req: any) {
    return this.auth.login(body, {
      ip: clientIp(req),
      userAgent: String(req.headers?.['user-agent'] || ''),
    });
  }

  @Post('refresh')
  refresh(@Body() body: { refreshToken: string }, @Req() req: any) {
    return this.auth.refresh(body.refreshToken, {
      ip: clientIp(req),
      userAgent: String(req.headers?.['user-agent'] || ''),
    });
  }

  @Post('logout')
  @UseGuards(AuthGuard('jwt'))
  logout(@Req() req: { user: { id: string }; headers?: any }, @Body() body: { sessionId?: string }) {
    const sid = body?.sessionId;
    return this.auth.logout(req.user.id, sid);
  }

  @Post('forgot-password')
  forgot(@Body() body: { email: string }, @Req() req: any) {
    return this.auth.requestPasswordReset(body.email, { ip: clientIp(req) });
  }

  @Post('reset-password')
  reset(@Body() body: { token: string; password: string }) {
    return this.auth.resetPassword(body.token, body.password);
  }

  @Post('verify-email')
  verifyEmail(@Body() body: { token: string }, @Query('token') qToken?: string) {
    return this.auth.verifyEmail(body?.token || qToken || '');
  }

  @Post('resend-verification')
  @UseGuards(AuthGuard('jwt'))
  resend(@Req() req: { user: { id: string } }) {
    return this.auth.requestEmailVerification(req.user.id);
  }

  @Post('change-password')
  @UseGuards(AuthGuard('jwt'))
  changePassword(
    @Req() req: { user: { id: string } },
    @Body() body: { currentPassword: string; nextPassword: string },
  ) {
    return this.auth.changePassword(req.user.id, body.currentPassword, body.nextPassword);
  }

  @Post('telegram')
  telegram(
    @Body() body: { telegramId?: string; username?: string; name?: string; initData?: string },
    @Req() req: any,
  ) {
    return this.auth.telegramLogin(body, {
      ip: clientIp(req),
      userAgent: String(req.headers?.['user-agent'] || ''),
    });
  }

  @Post('seller/apply')
  @UseGuards(AuthGuard('jwt'))
  apply(
    @Req() req: { user: { id: string } },
    @Body()
    body: {
      storeName: string;
      storeSlug?: string;
      description?: string;
      country?: string;
      website?: string;
    },
  ) {
    return this.auth.createSellerApplication(req.user.id, body);
  }

  @Get('seller/application')
  @UseGuards(AuthGuard('jwt'))
  myApplication(@Req() req: { user: { id: string } }) {
    return this.auth.mySellerApplication(req.user.id);
  }

  @Get('sessions')
  @UseGuards(AuthGuard('jwt'))
  sessions(@Req() req: { user: { id: string } }) {
    return this.auth.listSessions(req.user.id);
  }

  @Delete('sessions/:id')
  @UseGuards(AuthGuard('jwt'))
  revoke(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    return this.auth.revokeSession(req.user.id, id);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  me(@Req() req: { user: { id: string } }) {
    return this.auth.me(req.user.id);
  }
}

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'dev-secret-change-me',
    }),
    MailerModule,
    forwardRef(() => BillingModule),
  ],
  providers: [AuthService, JwtStrategy, AuditService, AuthorizationService, FeatureFlagsService, RateLimitService],
  controllers: [AuthController],
  exports: [AuthService, JwtModule, AuditService, AuthorizationService, FeatureFlagsService, RateLimitService],
})
export class AuthModule {}
