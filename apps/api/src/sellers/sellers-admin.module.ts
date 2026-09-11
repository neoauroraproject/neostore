import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role, SellerApplicationStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../auth/audit.service';
import { AuthModule } from '../auth/auth.module';
import { MailerModule, MailerService } from '../mailer/mailer.module';
import { PlatformModule, PlatformService } from '../platform/platform.module';
import { WalletModule, WalletService } from '../wallet/wallet.module';

@Injectable()
export class SellersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platform: PlatformService,
    private readonly audit: AuditService,
    private readonly mailer: MailerService,
    private readonly wallet: WalletService,
  ) {}

  async listApplications(userId: string, status?: string) {
    await this.platform.requireSuper(userId);
    return this.prisma.sellerApplication.findMany({
      where: status ? { status: status as SellerApplicationStatus } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, email: true, name: true, status: true, createdAt: true } },
        workspace: { select: { id: true, name: true, slug: true, status: true } },
      },
    });
  }

  async approve(actorId: string, applicationId: string, note?: string) {
    await this.platform.requireSuper(actorId);
    const app = await this.prisma.sellerApplication.findUnique({
      where: { id: applicationId },
      include: { user: true },
    });
    if (!app) throw new BadRequestException('Application not found');
    if (app.status !== SellerApplicationStatus.pending) {
      throw new BadRequestException('Application is not pending');
    }
    if (app.user.status !== UserStatus.active) {
      throw new BadRequestException('User account is not active');
    }

    let slug =
      (app.storeSlug || app.storeName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'store';
    let n = 1;
    const base = slug;
    while (await this.prisma.workspace.findUnique({ where: { slug } })) {
      slug = `${base}-${n++}`;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({
        data: {
          name: app.storeName,
          slug,
          status: 'active',
          members: { create: { userId: app.userId, role: Role.workspace_owner } },
          store: {
            create: {
              title: app.storeName,
              slug,
              description: app.description,
              paymentConfig: {
                methods: { manual_bank: true, manual_crypto: true, cryptomus: false },
                cards: [],
              },
            },
          },
        },
        include: { store: true },
      });

      // Platform role stays customer unless already super_admin; membership carries seller ops.
      if (app.user.role === Role.customer) {
        await tx.user.update({
          where: { id: app.userId },
          data: { role: Role.workspace_owner },
        });
      }

      const updated = await tx.sellerApplication.update({
        where: { id: app.id },
        data: {
          status: SellerApplicationStatus.approved,
          reviewedById: actorId,
          reviewedAt: new Date(),
          reviewNote: note || null,
          workspaceId: workspace.id,
          storeSlug: slug,
        },
      });

      return { workspace, application: updated };
    });

    await this.audit.log({
      actorUserId: actorId,
      action: 'seller_application.approve',
      entityType: 'SellerApplication',
      entityId: app.id,
      meta: { workspaceId: result.workspace.id, userId: app.userId },
    });

    if (app.user.email) {
      await this.mailer.send({
        to: app.user.email,
        subject: 'Your NeoStore seller application was approved',
        text: `Your store "${app.storeName}" is ready. Sign in to the admin and open workspace ${result.workspace.slug}.`,
      });
    }

    return result;
  }

  async reject(actorId: string, applicationId: string, note?: string) {
    await this.platform.requireSuper(actorId);
    const app = await this.prisma.sellerApplication.findUnique({
      where: { id: applicationId },
      include: { user: true },
    });
    if (!app) throw new BadRequestException('Application not found');
    if (app.status !== SellerApplicationStatus.pending) {
      throw new BadRequestException('Application is not pending');
    }
    const updated = await this.prisma.sellerApplication.update({
      where: { id: app.id },
      data: {
        status: SellerApplicationStatus.rejected,
        reviewedById: actorId,
        reviewedAt: new Date(),
        reviewNote: note || null,
      },
    });
    await this.audit.log({
      actorUserId: actorId,
      action: 'seller_application.reject',
      entityType: 'SellerApplication',
      entityId: app.id,
      meta: { note },
    });
    if (app.user.email) {
      await this.mailer.send({
        to: app.user.email,
        subject: 'Your NeoStore seller application was rejected',
        text: note || 'Your seller application was not approved.',
      });
    }
    return updated;
  }

  async listSellers(userId: string) {
    await this.platform.requireSuper(userId);
    const workspaces = await this.prisma.workspace.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        store: true,
        members: {
          where: { role: Role.workspace_owner },
          include: { user: { select: { id: true, email: true, name: true, status: true, role: true } } },
        },
        _count: { select: { products: true, orders: true, customers: true } },
      },
    });
    return workspaces.map((w) => ({
      id: w.id,
      name: w.name,
      slug: w.slug,
      status: w.status,
      store: w.store,
      owners: w.members.map((m) => m.user),
      counts: w._count,
      createdAt: w.createdAt,
    }));
  }

  async getSeller(userId: string, workspaceId: string) {
    await this.platform.requireSuper(userId);
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        store: true,
        members: {
          include: { user: { select: { id: true, email: true, name: true, status: true, role: true } } },
        },
        sellerApplication: true,
      },
    });
    if (!workspace) throw new BadRequestException('Workspace not found');

    const [products, orders, finance] = await Promise.all([
      this.prisma.product.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          name: true,
          status: true,
          priceUsd: true,
          deliveryMode: true,
          visible: true,
          createdAt: true,
        },
      }),
      this.prisma.order.findMany({
        where: { workspaceId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          trackingCode: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
          product: { select: { name: true } },
        },
      }),
      this.wallet.sellerFinance(workspaceId),
    ]);

    return {
      workspace,
      products,
      orders,
      finance: {
        gross: finance.gross,
        orderCount: orders.filter((o) => o.status === 'Completed' || o.status === 'Delivered').length,
        commission: finance.platformCommission,
        settleable: finance.available,
        pending: finance.pending,
        settled: finance.settled,
        commissionRate: finance.commissionRate,
        commissionOverride: finance.commissionOverride,
      },
    };
  }

  async suspend(actorId: string, workspaceId: string, note?: string) {
    await this.platform.requireSuper(actorId);
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { status: 'suspended' },
    });
    const owners = await this.prisma.workspaceMember.findMany({
      where: { workspaceId, role: Role.workspace_owner },
    });
    for (const o of owners) {
      await this.prisma.user.update({
        where: { id: o.userId },
        data: { status: UserStatus.suspended },
      });
    }
    await this.audit.log({
      actorUserId: actorId,
      action: 'seller.suspend',
      entityType: 'Workspace',
      entityId: workspaceId,
      meta: { note },
    });
    return workspace;
  }

  async reactivate(actorId: string, workspaceId: string) {
    await this.platform.requireSuper(actorId);
    const workspace = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { status: 'active' },
    });
    const owners = await this.prisma.workspaceMember.findMany({
      where: { workspaceId, role: Role.workspace_owner },
    });
    for (const o of owners) {
      await this.prisma.user.update({
        where: { id: o.userId },
        data: { status: UserStatus.active },
      });
    }
    await this.audit.log({
      actorUserId: actorId,
      action: 'seller.reactivate',
      entityType: 'Workspace',
      entityId: workspaceId,
    });
    return workspace;
  }
}

@Controller('admin/platform')
@UseGuards(AuthGuard('jwt'))
export class SellersAdminController {
  constructor(private readonly sellers: SellersAdminService) {}

  @Get('applications')
  applications(@Req() req: { user: { id: string } }, @Query('status') status?: string) {
    return this.sellers.listApplications(req.user.id, status);
  }

  @Post('applications/:id/approve')
  approve(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() body: { note?: string },
  ) {
    return this.sellers.approve(req.user.id, id, body?.note);
  }

  @Post('applications/:id/reject')
  reject(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() body: { note?: string },
  ) {
    return this.sellers.reject(req.user.id, id, body?.note);
  }

  @Get('sellers')
  sellersList(@Req() req: { user: { id: string } }) {
    return this.sellers.listSellers(req.user.id);
  }

  @Get('sellers/:workspaceId')
  seller(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.sellers.getSeller(req.user.id, workspaceId);
  }

  @Post('sellers/:workspaceId/suspend')
  suspend(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { note?: string },
  ) {
    return this.sellers.suspend(req.user.id, workspaceId, body?.note);
  }

  @Post('sellers/:workspaceId/reactivate')
  reactivate(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.sellers.reactivate(req.user.id, workspaceId);
  }
}

@Module({
  imports: [AuthModule, MailerModule, PlatformModule, WalletModule],
  providers: [SellersAdminService],
  controllers: [SellersAdminController],
})
export class SellersAdminModule {}
