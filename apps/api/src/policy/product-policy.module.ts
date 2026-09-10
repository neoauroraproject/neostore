import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  OnModuleInit,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PolicyAction } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type PolicyDecision = {
  action: PolicyAction;
  reason?: string | null;
  ruleId?: string | null;
  ruleName?: string | null;
};

@Injectable()
export class ProductPolicyService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async assertSuper(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!u || u.role !== 'super_admin' || u.status !== 'active') {
      throw new ForbiddenException('Super admin only');
    }
    return u;
  }

  async onModuleInit() {
    const count = await this.prisma.productPolicyRule.count();
    if (count > 0) return;
    await this.prisma.productPolicyRule.createMany({
      data: [
        {
          name: 'Block weapons keywords',
          priority: 10,
          matchNameContains: 'weapon',
          action: PolicyAction.block,
          reason: 'Weapons and related listings are not allowed.',
        },
        {
          name: 'Review adult keywords',
          priority: 20,
          matchNameContains: 'adult',
          action: PolicyAction.review,
          reason: 'Flagged for manual review.',
        },
      ],
    });
  }

  list() {
    return this.prisma.productPolicyRule.findMany({ orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }] });
  }

  async create(body: {
    name: string;
    priority?: number;
    matchType?: string;
    matchCategoryContains?: string;
    matchNameContains?: string;
    action: PolicyAction;
    reason?: string;
  }) {
    if (!body.name?.trim()) throw new BadRequestException('name required');
    return this.prisma.productPolicyRule.create({
      data: {
        name: body.name.trim(),
        priority: body.priority ?? 100,
        matchType: body.matchType || null,
        matchCategoryContains: body.matchCategoryContains || null,
        matchNameContains: body.matchNameContains || null,
        action: body.action,
        reason: body.reason || null,
      },
    });
  }

  async patch(
    id: string,
    body: Partial<{
      name: string;
      priority: number;
      enabled: boolean;
      matchType: string | null;
      matchCategoryContains: string | null;
      matchNameContains: string | null;
      action: PolicyAction;
      reason: string | null;
    }>,
  ) {
    try {
      return await this.prisma.productPolicyRule.update({ where: { id }, data: body });
    } catch {
      throw new NotFoundException('Rule not found');
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.productPolicyRule.delete({ where: { id } });
      return { ok: true };
    } catch {
      throw new NotFoundException('Rule not found');
    }
  }

  async evaluate(input: {
    name: string;
    type?: string | null;
    categoryName?: string | null;
  }): Promise<PolicyDecision> {
    const rules = await this.prisma.productPolicyRule.findMany({
      where: { enabled: true },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    const name = (input.name || '').toLowerCase();
    const type = (input.type || '').toLowerCase();
    const category = (input.categoryName || '').toLowerCase();

    for (const rule of rules) {
      if (rule.matchType && rule.matchType.toLowerCase() !== type) continue;
      if (
        rule.matchCategoryContains &&
        !category.includes(rule.matchCategoryContains.toLowerCase())
      ) {
        continue;
      }
      if (rule.matchNameContains && !name.includes(rule.matchNameContains.toLowerCase())) {
        continue;
      }
      return {
        action: rule.action,
        reason: rule.reason,
        ruleId: rule.id,
        ruleName: rule.name,
      };
    }
    return { action: 'allow', reason: null, ruleId: null, ruleName: null };
  }

  async ensureAllowed(input: {
    name: string;
    type?: string | null;
    categoryName?: string | null;
  }) {
    const decision = await this.evaluate(input);
    if (decision.action === 'block') {
      throw new BadRequestException(
        decision.reason ||
          `Product blocked by policy${decision.ruleName ? `: ${decision.ruleName}` : ''}`,
      );
    }
    return decision;
  }
}

@Controller('admin/platform/product-policy')
@UseGuards(AuthGuard('jwt'))
class ProductPolicyController {
  constructor(private policy: ProductPolicyService) {}

  @Get()
  async list(@Req() req: { user: { id: string } }) {
    await this.policy.assertSuper(req.user.id);
    return this.policy.list();
  }

  @Post()
  async create(
    @Req() req: { user: { id: string } },
    @Body()
    body: {
      name: string;
      priority?: number;
      matchType?: string;
      matchCategoryContains?: string;
      matchNameContains?: string;
      action: PolicyAction;
      reason?: string;
    },
  ) {
    await this.policy.assertSuper(req.user.id);
    return this.policy.create(body);
  }

  @Patch(':id')
  async patch(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body()
    body: Partial<{
      name: string;
      priority: number;
      enabled: boolean;
      matchType: string | null;
      matchCategoryContains: string | null;
      matchNameContains: string | null;
      action: PolicyAction;
      reason: string | null;
    }>,
  ) {
    await this.policy.assertSuper(req.user.id);
    return this.policy.patch(id, body);
  }

  @Delete(':id')
  async remove(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    await this.policy.assertSuper(req.user.id);
    return this.policy.remove(id);
  }

  @Post('evaluate')
  async evaluate(
    @Req() req: { user: { id: string } },
    @Body() body: { name: string; type?: string; categoryName?: string },
  ) {
    await this.policy.assertSuper(req.user.id);
    return this.policy.evaluate(body);
  }
}

@Module({
  providers: [ProductPolicyService],
  controllers: [ProductPolicyController],
  exports: [ProductPolicyService],
})
export class ProductPolicyModule {}
