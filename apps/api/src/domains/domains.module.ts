import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Req,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DomainStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { resolveTxt, resolveCname } from 'dns/promises';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceGuardService, CatalogModule } from '../catalog/catalog.module';
import { FeatureFlagsService } from '../auth/feature-flags.service';
import { AuditService } from '../auth/audit.service';
import { AuthModule } from '../auth/auth.module';
import { PERMISSIONS } from '../auth/rbac';

function normalizeHost(raw: string) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.$/, '');
}

@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceGuardService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditService,
  ) {}

  private platformEdgeHost() {
    return (
      process.env.PLATFORM_EDGE_HOST ||
      process.env.DOMAIN ||
      'stores.neostore.local'
    )
      .toLowerCase()
      .replace(/\.$/, '');
  }

  async list(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.DOMAINS_VIEW);
    await this.flags.requireFeature('custom_domains', { workspaceId });
    return this.prisma.storeDomain.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async add(userId: string, workspaceId: string, hostnameRaw: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.DOMAINS_MANAGE);
    await this.flags.requireFeature('custom_domains', { workspaceId });
    const hostname = normalizeHost(hostnameRaw);
    if (!hostname || !/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname)) {
      throw new BadRequestException('Invalid hostname');
    }
    if (hostname === this.platformEdgeHost()) {
      throw new BadRequestException('Cannot use the platform hostname');
    }
    const token = `ns-verify-${randomBytes(12).toString('hex')}`;
    const row = await this.prisma.storeDomain.create({
      data: {
        workspaceId,
        hostname,
        verificationToken: token,
        status: DomainStatus.pending,
        isPrimary: false,
      },
    });
    await this.audit.log({
      actorUserId: userId,
      workspaceId,
      action: 'domain.create',
      entityType: 'StoreDomain',
      entityId: row.id,
      after: { hostname, status: row.status },
    });
    return {
      ...row,
      dns: {
        txtName: `_neostore-challenge.${hostname}`,
        txtValue: token,
        cnameName: hostname,
        cnameTarget: this.platformEdgeHost(),
      },
    };
  }

  async verify(userId: string, workspaceId: string, domainId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.DOMAINS_MANAGE);
    await this.flags.requireFeature('custom_domains', { workspaceId });
    const row = await this.prisma.storeDomain.findFirst({ where: { id: domainId, workspaceId } });
    if (!row) throw new NotFoundException('Domain not found');

    await this.prisma.storeDomain.update({
      where: { id: row.id },
      data: { status: DomainStatus.verifying, lastError: null },
    });

    let ok = false;
    let error: string | null = null;
    try {
      const txtHost = `_neostore-challenge.${row.hostname}`;
      const txt = await resolveTxt(txtHost).catch(() => [] as string[][]);
      const flat = txt.map((parts) => parts.join(''));
      if (flat.some((v) => v.includes(row.verificationToken))) ok = true;

      if (!ok) {
        const cname = await resolveCname(row.hostname).catch(() => [] as string[]);
        const edge = this.platformEdgeHost();
        if (cname.some((c) => c.replace(/\.$/, '').toLowerCase() === edge)) ok = true;
      }
      if (!ok) error = 'DNS TXT or CNAME not found yet';
    } catch (e: any) {
      error = e?.message || 'DNS lookup failed';
    }

    // Dev escape hatch for local installs without real DNS
    if (!ok && process.env.DOMAIN_VERIFY_SKIP === '1') {
      ok = true;
      error = null;
    }

    const updated = await this.prisma.storeDomain.update({
      where: { id: row.id },
      data: ok
        ? { status: DomainStatus.active, verifiedAt: new Date(), lastError: null }
        : { status: DomainStatus.failed, lastError: error },
    });

    await this.audit.log({
      actorUserId: userId,
      workspaceId,
      action: ok ? 'domain.verify_ok' : 'domain.verify_fail',
      entityType: 'StoreDomain',
      entityId: row.id,
      after: { status: updated.status, lastError: updated.lastError },
    });

    return {
      ...updated,
      dns: {
        txtName: `_neostore-challenge.${row.hostname}`,
        txtValue: row.verificationToken,
        cnameName: row.hostname,
        cnameTarget: this.platformEdgeHost(),
      },
    };
  }

  async remove(userId: string, workspaceId: string, domainId: string) {
    await this.access.requireMember(userId, workspaceId, PERMISSIONS.DOMAINS_MANAGE);
    const result = await this.prisma.storeDomain.deleteMany({ where: { id: domainId, workspaceId } });
    if (!result.count) throw new NotFoundException('Domain not found');
    await this.audit.log({
      actorUserId: userId,
      workspaceId,
      action: 'domain.delete',
      entityType: 'StoreDomain',
      entityId: domainId,
    });
    return { ok: true };
  }

  async resolveWorkspaceIdByHost(hostnameRaw: string): Promise<string | null> {
    const hostname = normalizeHost(hostnameRaw);
    if (!hostname) return null;
    const row = await this.prisma.storeDomain.findFirst({
      where: { hostname, status: DomainStatus.active },
      select: { workspaceId: true },
    });
    return row?.workspaceId || null;
  }
}

@Controller('admin/workspaces/:workspaceId/domains')
@UseGuards(AuthGuard('jwt'))
export class DomainsAdminController {
  constructor(private readonly domains: DomainsService) {}

  @Get()
  list(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.domains.list(req.user.id, workspaceId);
  }

  @Post()
  add(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { hostname?: string },
  ) {
    return this.domains.add(req.user.id, workspaceId, String(body?.hostname || ''));
  }

  @Post(':domainId/verify')
  verify(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.verify(req.user.id, workspaceId, domainId);
  }

  @Delete(':domainId')
  remove(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.remove(req.user.id, workspaceId, domainId);
  }
}

@Module({
  imports: [CatalogModule, AuthModule],
  providers: [DomainsService],
  controllers: [DomainsAdminController],
  exports: [DomainsService],
})
export class DomainsModule {}
