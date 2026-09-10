import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAGS,
  type FeatureFlag,
} from '@neostore/permissions';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FeatureFlagsService {
  constructor(private readonly prisma: PrismaService) {}

  private async platformValue(): Promise<Record<string, unknown>> {
    const row = await this.prisma.platformSettings.findUnique({ where: { id: 'default' } });
    return ((row?.value || {}) as Record<string, unknown>) || {};
  }

  async globalFlags(): Promise<Record<FeatureFlag, boolean>> {
    const value = await this.platformValue();
    const stored = (value.featureFlags || {}) as Partial<Record<FeatureFlag, boolean>>;
    const out = { ...DEFAULT_FEATURE_FLAGS };
    for (const key of FEATURE_FLAGS) {
      if (typeof stored[key] === 'boolean') out[key] = stored[key]!;
    }
    return out;
  }

  async setGlobalFlags(patch: Partial<Record<FeatureFlag, boolean>>) {
    const current = await this.platformValue();
    const nextFlags = { ...(await this.globalFlags()), ...patch };
    const next = { ...current, featureFlags: nextFlags };
    await this.prisma.platformSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', value: next as object },
      update: { value: next as object },
    });
    return nextFlags;
  }

  /**
   * Order: global kill-switch → tenant override → default.
   * Plan entitlements hook lands with SaaS plans (Phase 9).
   */
  async hasFeature(flag: FeatureFlag, opts?: { workspaceId?: string }): Promise<boolean> {
    const global = await this.globalFlags();
    if (global[flag] === false) return false;

    if (opts?.workspaceId) {
      const store = await this.prisma.storeProfile.findUnique({
        where: { workspaceId: opts.workspaceId },
        select: { branding: true },
      });
      const branding = (store?.branding || {}) as Record<string, unknown>;
      const tenantFlags = (branding.featureFlags || {}) as Partial<Record<FeatureFlag, boolean>>;
      if (typeof tenantFlags[flag] === 'boolean') return tenantFlags[flag]!;
    }

    // After tenant override, feature is on if global default is true
    return Boolean(global[flag]);
  }

  async requireFeature(flag: FeatureFlag, opts?: { workspaceId?: string }) {
    const ok = await this.hasFeature(flag, opts);
    if (!ok) throw new ForbiddenException(`Feature disabled: ${flag}`);
  }
}
