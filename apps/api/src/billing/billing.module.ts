import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Req,
  UseGuards,
  forwardRef,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { CatalogModule, WorkspaceGuardService } from '../catalog/catalog.module';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from './plans.service';

@Injectable()
export class BillingAdminService {
  constructor(
    private prisma: PrismaService,
    private plans: PlansService,
    private access: WorkspaceGuardService,
  ) {}

  private async requireSuper(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || u.role !== 'super_admin' || u.status !== 'active') {
      throw new ForbiddenException('Super admin only');
    }
    return u;
  }

  async listPlans(userId: string) {
    await this.requireSuper(userId);
    return this.plans.list();
  }

  async listSubscriptions(userId: string) {
    await this.requireSuper(userId);
    return this.prisma.workspaceSubscription.findMany({
      include: { plan: true, workspace: { select: { id: true, name: true, slug: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  }

  async assign(userId: string, workspaceId: string, planCode: string, status?: 'trial' | 'active') {
    await this.requireSuper(userId);
    const ws = await this.prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!ws) throw new BadRequestException('Workspace not found');
    return this.plans.assignPlan(workspaceId, planCode, status || 'active');
  }

  async sellerPlan(userId: string, workspaceId: string) {
    await this.access.requireMember(userId, workspaceId);
    return this.plans.getWorkspaceEntitlements(workspaceId);
  }
}

@Controller('admin/platform/billing')
@UseGuards(AuthGuard('jwt'))
class PlatformBillingController {
  constructor(private billing: BillingAdminService) {}

  @Get('plans')
  plans(@Req() req: { user: { id: string } }) {
    return this.billing.listPlans(req.user.id);
  }

  @Get('subscriptions')
  subscriptions(@Req() req: { user: { id: string } }) {
    return this.billing.listSubscriptions(req.user.id);
  }

  @Post('workspaces/:workspaceId/assign')
  assign(
    @Req() req: { user: { id: string } },
    @Param('workspaceId') workspaceId: string,
    @Body() body: { planCode: string; status?: 'trial' | 'active' },
  ) {
    if (!body.planCode) throw new BadRequestException('planCode required');
    return this.billing.assign(req.user.id, workspaceId, body.planCode, body.status);
  }
}

@Controller('admin/workspaces/:workspaceId/billing')
@UseGuards(AuthGuard('jwt'))
class SellerBillingController {
  constructor(private billing: BillingAdminService) {}

  @Get('plan')
  plan(@Req() req: { user: { id: string } }, @Param('workspaceId') workspaceId: string) {
    return this.billing.sellerPlan(req.user.id, workspaceId);
  }
}

@Module({
  imports: [forwardRef(() => CatalogModule)],
  providers: [PlansService, BillingAdminService],
  controllers: [PlatformBillingController, SellerBillingController],
  exports: [PlansService],
})
export class BillingModule {}
