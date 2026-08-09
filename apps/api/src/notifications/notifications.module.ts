import { Controller, Get, Injectable, Module, Param, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformModule, PlatformService } from '../platform/platform.module';
import { MailerModule, MailerService } from '../mailer/mailer.module';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';

@Injectable()
export class NotificationDispatcher {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: MailerService,
  ) {}

  /** Central notify helper with short-window dedupe via payload.dedupeKey */
  async notify(input: {
    event: string;
    customerId?: string;
    channels?: Array<'in_app' | 'email'>;
    title: string;
    body: string;
    email?: string;
    dedupeKey: string;
  }) {
    const channels = input.channels || ['in_app'];
    const results: Record<string, string> = {};

    if (channels.includes('in_app') && input.customerId) {
      const recent = await this.prisma.customerNotification.findFirst({
        where: {
          customerId: input.customerId,
          type: input.event,
          createdAt: { gte: new Date(Date.now() - 10 * 60_000) },
        },
        orderBy: { createdAt: 'desc' },
      });
      const priorKey = recent ? String((recent.payload as { dedupeKey?: string })?.dedupeKey || '') : '';
      if (priorKey === input.dedupeKey) {
        return { skipped: true, reason: 'duplicate' };
      }
      await this.prisma.customerNotification.create({
        data: {
          customerId: input.customerId,
          type: input.event,
          title: input.title,
          message: input.body,
          payload: { dedupeKey: input.dedupeKey },
        },
      });
      results.in_app = 'sent';
    }

    if (channels.includes('email') && input.email) {
      try {
        await this.mailer.send({
          to: input.email,
          subject: input.title,
          text: input.body,
          html: `<p>${input.body.replace(/\n/g, '<br/>')}</p>`,
        });
        results.email = 'sent';
      } catch {
        results.email = 'failed';
      }
    }

    return { ok: true, results };
  }
}

@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  list(limit = 50) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
  }
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async products(workspaceId: string | null, q: string, take = 30) {
    const query = q.trim();
    if (!query) return [];
    return this.prisma.product.findMany({
      where: {
        ...(workspaceId ? { workspaceId } : {}),
        visible: true,
        status: 'active',
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
      },
      take,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        description: true,
        priceUsd: true,
        workspaceId: true,
        imageUrl: true,
      },
    });
  }

  async customers(workspaceId: string, q: string, take = 30) {
    const query = q.trim();
    if (!query) return [];
    return this.prisma.customer.findMany({
      where: {
        workspaceId,
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
          { token: { contains: query, mode: 'insensitive' } },
        ],
      },
      take,
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, token: true, createdAt: true },
    });
  }
}

@Controller('admin/platform/security')
@UseGuards(AuthGuard('jwt'))
export class AuditController {
  constructor(
    private readonly platform: PlatformService,
    private readonly audits: AuditQueryService,
  ) {}

  @Get('audit-logs')
  async list(@Req() req: { user: { id: string } }, @Query('limit') limit?: string) {
    await this.platform.requireSuper(req.user.id);
    const items = await this.audits.list(Number(limit || 50));
    return {
      items: items.map((a) => ({
        id: a.id,
        actorUserId: a.actorUserId,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        meta: a.meta,
        createdAt: a.createdAt,
      })),
    };
  }
}

@Controller('admin/platform/backups')
@UseGuards(AuthGuard('jwt'))
export class BackupsController {
  constructor(private readonly platform: PlatformService) {}

  @Get('status')
  async status(@Req() req: { user: { id: string } }) {
    await this.platform.requireSuper(req.user.id);
    const fs = await import('fs');
    const path = await import('path');
    const candidates = [
      path.join(process.env.STORAGE_LOCAL_PATH || '/data/storage', 'backups', 'latest.json'),
      path.join('/opt/neostore/backups/latest.json'),
    ];
    for (const p of candidates) {
      try {
        if (fs.existsSync(p)) {
          return JSON.parse(fs.readFileSync(p, 'utf8'));
        }
      } catch {
        /* continue */
      }
    }
    return {
      ok: false,
      message:
        'No backup recorded. Run install/backup.sh on the host (see docs/PHASE6-READINESS.md).',
    };
  }
}

@Controller('public/search')
export class PublicSearchController {
  constructor(private readonly search: SearchService) {}

  @Get('products')
  products(@Query('q') q = '', @Query('workspaceId') workspaceId?: string) {
    return this.search.products(workspaceId || null, q);
  }
}

@Controller('admin/workspaces/:workspaceId/search')
@UseGuards(AuthGuard('jwt'))
export class WorkspaceSearchController {
  constructor(
    private readonly search: SearchService,
    private readonly access: WorkspaceGuardService,
  ) {}

  @Get()
  async searchAll(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Query('q') q = '',
  ) {
    await this.access.requireMember(req.user.id, workspaceId);
    const [products, customers] = await Promise.all([
      this.search.products(workspaceId, q),
      this.search.customers(workspaceId, q),
    ]);
    return { products, customers };
  }
}

@Module({
  imports: [PlatformModule, MailerModule, CatalogModule],
  providers: [NotificationDispatcher, AuditQueryService, SearchService],
  controllers: [AuditController, BackupsController, PublicSearchController, WorkspaceSearchController],
  exports: [NotificationDispatcher, AuditQueryService, SearchService],
})
export class NotificationsModule {}
