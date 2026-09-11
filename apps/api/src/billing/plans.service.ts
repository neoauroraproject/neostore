import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type PlanFeatures = Record<string, boolean | number | string>;

const DEFAULT_PLANS = [
  {
    code: 'free',
    name: 'Free',
    description: 'Launch a store and sell with seller-collected payments.',
    priceMonthly: 0,
    priceYearly: 0,
    sortOrder: 10,
    features: {
      custom_domains: false,
      advanced_api: false,
      webhooks: false,
      seller_payment_gateway: true,
      telegram_bots: true,
      white_label: false,
      telegram_stars: false,
      platform_collected_payments: false,
      neo_payments: true,
    },
    limits: { products: 50, apiKeys: 0, webhooks: 0 },
  },
  {
    code: 'starter',
    name: 'Starter',
    description: 'Custom domain, API access, and outbound webhooks.',
    priceMonthly: 19,
    priceYearly: 190,
    sortOrder: 20,
    features: {
      custom_domains: true,
      advanced_api: true,
      webhooks: true,
      seller_payment_gateway: true,
      telegram_bots: true,
      white_label: false,
      telegram_stars: false,
      platform_collected_payments: false,
      neo_payments: true,
    },
    limits: { products: 500, apiKeys: 5, webhooks: 5 },
  },
  {
    code: 'pro',
    name: 'Pro',
    description: 'White-label storefront and higher limits.',
    priceMonthly: 49,
    priceYearly: 490,
    sortOrder: 30,
    features: {
      custom_domains: true,
      advanced_api: true,
      webhooks: true,
      seller_payment_gateway: true,
      telegram_bots: true,
      white_label: true,
      telegram_stars: false,
      platform_collected_payments: false,
      neo_payments: true,
    },
    limits: { products: 5000, apiKeys: 20, webhooks: 20 },
  },
  {
    code: 'business',
    name: 'Business',
    description: 'Mode A entitlements when platform collection is enabled.',
    priceMonthly: 149,
    priceYearly: 1490,
    sortOrder: 40,
    features: {
      custom_domains: true,
      advanced_api: true,
      webhooks: true,
      seller_payment_gateway: true,
      telegram_bots: true,
      white_label: true,
      telegram_stars: true,
      platform_collected_payments: true,
      neo_payments: true,
    },
    limits: { products: 50000, apiKeys: 100, webhooks: 100 },
  },
] as const;

@Injectable()
export class PlansService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    for (const plan of DEFAULT_PLANS) {
      await this.prisma.plan.upsert({
        where: { code: plan.code },
        create: {
          code: plan.code,
          name: plan.name,
          description: plan.description,
          priceMonthly: plan.priceMonthly,
          priceYearly: plan.priceYearly,
          sortOrder: plan.sortOrder,
          features: plan.features as object,
          limits: plan.limits as object,
        },
        update: {
          name: plan.name,
          description: plan.description,
          priceMonthly: plan.priceMonthly,
          priceYearly: plan.priceYearly,
          sortOrder: plan.sortOrder,
          features: plan.features as object,
          limits: plan.limits as object,
        },
      });
    }
  }

  list() {
    return this.prisma.plan.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } });
  }

  async getWorkspaceEntitlements(workspaceId: string) {
    const sub = await this.prisma.workspaceSubscription.findUnique({
      where: { workspaceId },
      include: { plan: true },
    });
    if (!sub || !['active', 'trial'].includes(sub.status)) {
      const free = await this.prisma.plan.findUnique({ where: { code: 'free' } });
      return {
        planCode: 'free',
        status: 'none' as const,
        features: (free?.features as PlanFeatures) || {},
        limits: (free?.limits as Record<string, number>) || {},
        subscription: null,
      };
    }
    return {
      planCode: sub.plan.code,
      status: sub.status,
      features: (sub.plan.features as PlanFeatures) || {},
      limits: (sub.plan.limits as Record<string, number>) || {},
      subscription: sub,
    };
  }

  async hasPlanFeature(workspaceId: string, feature: string): Promise<boolean> {
    const entitlements = await this.getWorkspaceEntitlements(workspaceId);
    const value = entitlements.features[feature];
    return value === true;
  }

  async assignPlan(workspaceId: string, planCode: string, status: 'trial' | 'active' = 'active') {
    const plan = await this.prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan) throw new Error(`Plan not found: ${planCode}`);
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    return this.prisma.workspaceSubscription.upsert({
      where: { workspaceId },
      create: {
        workspaceId,
        planId: plan.id,
        status,
        currentPeriodEnd: periodEnd,
        trialEndsAt: status === 'trial' ? periodEnd : null,
      },
      update: {
        planId: plan.id,
        status,
        currentPeriodEnd: periodEnd,
        trialEndsAt: status === 'trial' ? periodEnd : null,
      },
      include: { plan: true },
    });
  }
}
