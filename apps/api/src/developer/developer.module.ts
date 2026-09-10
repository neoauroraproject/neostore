import { createHash, createHmac, randomBytes } from 'crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PERMISSIONS } from '../auth/rbac';
import { BillingModule } from '../billing/billing.module';
import { PlansService } from '../billing/plans.service';
import { CatalogModule, WorkspaceGuardService } from '../catalog/catalog.module';
import { EventBus } from '../extensions/event-bus';
import { ExtensionsModule } from '../extensions/extensions.module';
import { PrismaService } from '../prisma/prisma.service';

function hashKey(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}

function generateApiKey() {
  const raw = `ns_${randomBytes(24).toString('base64url')}`;
  return { raw, prefix: raw.slice(0, 10), hash: hashKey(raw) };
}

@Injectable()
export class ApiKeysService {
  constructor(
    private prisma: PrismaService,
    private access: WorkspaceGuardService,
    private plans: PlansService,
  ) {}

  async list(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    const keys = await this.prisma.apiKey.findMany({
      where: { workspaceId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return keys;
  }

  async create(
    userId: string,
    workspaceId: string,
    body: { name: string; scopes?: string[]; expiresAt?: string },
  ) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    if (!(await this.plans.hasPlanFeature(workspaceId, 'advanced_api'))) {
      throw new ForbiddenException('API keys require Starter plan or higher');
    }
    const entitlements = await this.plans.getWorkspaceEntitlements(workspaceId);
    const limit = Number(entitlements.limits.apiKeys ?? 0);
    const count = await this.prisma.apiKey.count({ where: { workspaceId, revokedAt: null } });
    if (limit > 0 && count >= limit) {
      throw new BadRequestException(`API key limit reached (${limit})`);
    }
    if (!body.name?.trim()) throw new BadRequestException('name required');
    const generated = generateApiKey();
    const row = await this.prisma.apiKey.create({
      data: {
        workspaceId,
        name: body.name.trim(),
        keyPrefix: generated.prefix,
        keyHash: generated.hash,
        scopes: body.scopes || ['orders:read', 'products:read', 'products:write'],
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
    });
    return {
      id: row.id,
      name: row.name,
      keyPrefix: row.keyPrefix,
      scopes: row.scopes,
      createdAt: row.createdAt,
      apiKey: generated.raw,
      warning: 'Copy this key now. It will not be shown again.',
    };
  }

  async revoke(userId: string, workspaceId: string, id: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    const result = await this.prisma.apiKey.updateMany({
      where: { id, workspaceId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException('API key not found');
    return { ok: true };
  }

  async authenticate(rawKey: string) {
    if (!rawKey?.startsWith('ns_')) return null;
    const key = await this.prisma.apiKey.findUnique({ where: { keyHash: hashKey(rawKey) } });
    if (!key || key.revokedAt) return null;
    if (key.expiresAt && key.expiresAt.getTime() < Date.now()) return null;
    await this.prisma.apiKey.update({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });
    return key;
  }

  hasScope(key: { scopes: unknown }, scope: string) {
    const scopes = Array.isArray(key.scopes) ? (key.scopes as string[]) : [];
    return scopes.includes(scope) || scopes.includes('*');
  }
}

@Injectable()
export class WebhooksService implements OnModuleInit {
  constructor(
    private prisma: PrismaService,
    private access: WorkspaceGuardService,
    private plans: PlansService,
    private bus: EventBus,
  ) {}

  onModuleInit() {
    const map: Record<string, string> = {
      OrderCreated: 'order.created',
      PaymentCompleted: 'order.paid',
      OrderDelivered: 'order.fulfilled',
      ProductUpdated: 'product.updated',
    };
    for (const [internal, external] of Object.entries(map)) {
      this.bus.on(internal, async (payload) => {
        const workspaceId = String(payload.workspaceId || '');
        if (!workspaceId) return;
        const event =
          external === 'product.updated' && payload.action === 'create'
            ? 'product.created'
            : external;
        await this.dispatch(workspaceId, event, payload).catch(() => undefined);
      });
    }
  }

  async list(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    return this.prisma.webhookEndpoint.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        url: true,
        events: true,
        enabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async create(
    userId: string,
    workspaceId: string,
    body: { url: string; events?: string[]; secret?: string },
  ) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    if (!(await this.plans.hasPlanFeature(workspaceId, 'webhooks'))) {
      throw new ForbiddenException('Webhooks require Starter plan or higher');
    }
    if (!body.url?.startsWith('https://') && !body.url?.startsWith('http://')) {
      throw new BadRequestException('url must be http(s)');
    }
    const entitlements = await this.plans.getWorkspaceEntitlements(workspaceId);
    const limit = Number(entitlements.limits.webhooks ?? 0);
    const count = await this.prisma.webhookEndpoint.count({ where: { workspaceId, enabled: true } });
    if (limit > 0 && count >= limit) {
      throw new BadRequestException(`Webhook limit reached (${limit})`);
    }
    const secret = body.secret || randomBytes(16).toString('hex');
    const row = await this.prisma.webhookEndpoint.create({
      data: {
        workspaceId,
        url: body.url.trim(),
        secretEnc: secret,
        events: body.events || ['order.created', 'order.paid', 'order.fulfilled'],
      },
    });
    return {
      id: row.id,
      url: row.url,
      events: row.events,
      enabled: row.enabled,
      secret,
      warning: 'Store this signing secret securely.',
    };
  }

  async remove(userId: string, workspaceId: string, id: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    const result = await this.prisma.webhookEndpoint.deleteMany({ where: { id, workspaceId } });
    if (!result.count) throw new NotFoundException('Webhook not found');
    return { ok: true };
  }

  async patch(
    userId: string,
    workspaceId: string,
    id: string,
    body: { enabled?: boolean; events?: string[]; url?: string },
  ) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    const result = await this.prisma.webhookEndpoint.updateMany({
      where: { id, workspaceId },
      data: {
        enabled: body.enabled,
        events: body.events as object | undefined,
        url: body.url,
      },
    });
    if (!result.count) throw new NotFoundException('Webhook not found');
    return this.prisma.webhookEndpoint.findFirstOrThrow({
      where: { id, workspaceId },
      select: { id: true, url: true, events: true, enabled: true, createdAt: true, updatedAt: true },
    });
  }

  async recentDeliveries(userId: string, workspaceId: string, endpointId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.SETTINGS_MANAGE);
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id: endpointId, workspaceId },
    });
    if (!endpoint) throw new NotFoundException('Webhook not found');
    return this.prisma.webhookDelivery.findMany({
      where: { endpointId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async dispatch(workspaceId: string, event: string, payload: Record<string, unknown>) {
    if (!(await this.plans.hasPlanFeature(workspaceId, 'webhooks'))) return;
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { workspaceId, enabled: true },
    });
    for (const endpoint of endpoints) {
      const events = Array.isArray(endpoint.events) ? (endpoint.events as string[]) : [];
      if (events.length && !events.includes(event) && !events.includes('*')) continue;
      const body = JSON.stringify({
        id: randomBytes(8).toString('hex'),
        event,
        createdAt: new Date().toISOString(),
        data: payload,
      });
      const signature = endpoint.secretEnc
        ? createHmac('sha256', endpoint.secretEnc).update(body).digest('hex')
        : '';
      try {
        const res = await fetch(endpoint.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-neostore-event': event,
            ...(signature ? { 'x-neostore-signature': `sha256=${signature}` } : {}),
          },
          body,
          signal: AbortSignal.timeout(8000),
        });
        await this.prisma.webhookDelivery.create({
          data: {
            endpointId: endpoint.id,
            event,
            payload: payload as object,
            statusCode: res.status,
            success: res.ok,
            error: res.ok ? null : `HTTP ${res.status}`,
          },
        });
      } catch (err) {
        await this.prisma.webhookDelivery.create({
          data: {
            endpointId: endpoint.id,
            event,
            payload: payload as object,
            success: false,
            error: err instanceof Error ? err.message : 'delivery failed',
          },
        });
      }
    }
  }
}

@Controller('admin/workspaces/:workspaceId/developer')
@UseGuards(AuthGuard('jwt'))
class DeveloperController {
  constructor(
    private keys: ApiKeysService,
    private webhooks: WebhooksService,
  ) {}

  @Get('api-keys')
  listKeys(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.keys.list(req.user.id, workspaceId);
  }

  @Post('api-keys')
  createKey(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { name: string; scopes?: string[]; expiresAt?: string },
  ) {
    return this.keys.create(req.user.id, workspaceId, body);
  }

  @Delete('api-keys/:id')
  revokeKey(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.keys.revoke(req.user.id, workspaceId, id);
  }

  @Get('webhooks')
  listWebhooks(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.webhooks.list(req.user.id, workspaceId);
  }

  @Post('webhooks')
  createWebhook(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { url: string; events?: string[]; secret?: string },
  ) {
    return this.webhooks.create(req.user.id, workspaceId, body);
  }

  @Patch('webhooks/:id')
  patchWebhook(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @Body() body: { enabled?: boolean; events?: string[]; url?: string },
  ) {
    return this.webhooks.patch(req.user.id, workspaceId, id, body);
  }

  @Delete('webhooks/:id')
  deleteWebhook(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.webhooks.remove(req.user.id, workspaceId, id);
  }

  @Get('webhooks/:id/deliveries')
  deliveries(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    return this.webhooks.recentDeliveries(req.user.id, workspaceId, id);
  }
}

@Controller('v1')
class PublicApiV1Controller {
  constructor(
    private keys: ApiKeysService,
    private prisma: PrismaService,
  ) {}

  private async auth(
    authorization?: string,
    apiKeyHeader?: string,
  ) {
    const raw =
      apiKeyHeader ||
      (authorization?.toLowerCase().startsWith('bearer ')
        ? authorization.slice(7).trim()
        : authorization);
    if (!raw) throw new UnauthorizedException('API key required');
    const key = await this.keys.authenticate(raw);
    if (!key) throw new UnauthorizedException('Invalid API key');
    return key;
  }

  @Get('products')
  async products(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-api-key') apiKeyHeader: string | undefined,
    @Query('limit') limit?: string,
  ) {
    const key = await this.auth(authorization, apiKeyHeader);
    if (!this.keys.hasScope(key, 'products:read')) throw new ForbiddenException('Missing scope');
    return this.prisma.product.findMany({
      where: { workspaceId: key.workspaceId },
      take: Math.min(Number(limit) || 50, 200),
      orderBy: { updatedAt: 'desc' },
      include: { category: true },
    });
  }

  @Get('orders')
  async orders(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-api-key') apiKeyHeader: string | undefined,
    @Query('limit') limit?: string,
  ) {
    const key = await this.auth(authorization, apiKeyHeader);
    if (!this.keys.hasScope(key, 'orders:read')) throw new ForbiddenException('Missing scope');
    return this.prisma.order.findMany({
      where: { workspaceId: key.workspaceId },
      take: Math.min(Number(limit) || 50, 200),
      orderBy: { createdAt: 'desc' },
      include: { product: true, payment: true },
    });
  }

  @Get('me')
  async me(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-api-key') apiKeyHeader: string | undefined,
  ) {
    const key = await this.auth(authorization, apiKeyHeader);
    const workspace = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: key.workspaceId },
      select: { id: true, name: true, slug: true },
    });
    return {
      workspace,
      key: { id: key.id, name: key.name, scopes: key.scopes },
    };
  }
}

@Module({
  imports: [CatalogModule, BillingModule, ExtensionsModule],
  providers: [ApiKeysService, WebhooksService],
  controllers: [DeveloperController, PublicApiV1Controller],
  exports: [ApiKeysService, WebhooksService],
})
export class DeveloperModule {}
