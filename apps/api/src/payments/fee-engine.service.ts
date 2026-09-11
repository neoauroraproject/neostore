import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../billing/plans.service';
import { PlatformPaymentsService } from './platform-payments.service';
import {
  PLATFORM_CRYPTO_METHOD,
  clampRate,
  snapshotFromRate,
  type FeeSnapshot,
  type FeeSource,
} from './platform-payments.types';

@Injectable()
export class FeeEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PlatformPaymentsService,
    @Inject(forwardRef(() => PlansService)) private readonly plans: PlansService,
  ) {}

  /**
   * Precedence: store override → plan fee → provider fee → global default.
   */
  async resolve(workspaceId: string, method: string, amount: number): Promise<FeeSnapshot> {
    const cfg = await this.payments.getConfig();
    const ws = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { commissionRate: true, commissionOverride: true },
    });

    if (ws?.commissionOverride) {
      return snapshotFromRate('store', clampRate(Number(ws.commissionRate)), amount);
    }

    const entitlements = await this.plans.getWorkspaceEntitlements(workspaceId);
    const planFee = entitlements.features.transaction_fee;
    if (typeof planFee === 'number' && Number.isFinite(planFee)) {
      return snapshotFromRate('plan', clampRate(planFee), amount, { planCode: entitlements.planCode });
    }

    const provider = cfg.providers.platform_crypto;
    if (method === PLATFORM_CRYPTO_METHOD && typeof provider.feePercent === 'number') {
      return snapshotFromRate('provider', clampRate(provider.feePercent), amount, {
        providerId: 'platform_crypto',
      });
    }

    return snapshotFromRate('global', clampRate(cfg.fees.globalPercent), amount);
  }

  sourceLabel(source: FeeSource) {
    if (source === 'store') return 'Store override';
    if (source === 'plan') return 'Plan';
    if (source === 'provider') return 'Crypto provider';
    return 'Platform default';
  }
}
