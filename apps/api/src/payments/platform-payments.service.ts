import { BadRequestException, Inject, Injectable, forwardRef } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformService } from '../platform/platform.module';
import { PlansService } from '../billing/plans.service';
import { AuditService } from '../auth/audit.service';
import { FeatureFlagsService } from '../auth/feature-flags.service';
import { decryptSecret, encryptSecret } from '../telegram/telegram-crypto';
import { nowpaymentsPing } from './nowpayments-client';
import {
  DEFAULT_PAYMENTS_CONFIG,
  PLATFORM_CRYPTO_ID,
  PLATFORM_CRYPTO_METHOD,
  SELLER_OWNED_GATEWAY_IDS,
  SELLER_MANUAL_CRYPTO_ID,
  clampRate,
  type PaymentsPlatformConfig,
  type PlatformCryptoProvider,
} from './platform-payments.types';

function mergeConfig(raw: unknown): PaymentsPlatformConfig {
  const src = (raw || {}) as Partial<PaymentsPlatformConfig>;
  const modes = { ...DEFAULT_PAYMENTS_CONFIG.modes, ...(src.modes || {}) };
  const fees = {
    globalPercent: clampRate(
      Number(src.fees?.globalPercent ?? DEFAULT_PAYMENTS_CONFIG.fees.globalPercent),
    ),
  };
  const incoming = (src.providers?.platform_crypto || {}) as Partial<PlatformCryptoProvider>;
  const provider: PlatformCryptoProvider = {
    ...DEFAULT_PAYMENTS_CONFIG.providers.platform_crypto,
    ...incoming,
    id: 'platform_crypto',
    adapter: 'nowpayments',
    eligiblePlanCodes: Array.isArray(incoming.eligiblePlanCodes)
      ? incoming.eligiblePlanCodes.map(String)
      : DEFAULT_PAYMENTS_CONFIG.providers.platform_crypto.eligiblePlanCodes,
    blockedStoreIds: Array.isArray(incoming.blockedStoreIds)
      ? incoming.blockedStoreIds.map(String)
      : DEFAULT_PAYMENTS_CONFIG.providers.platform_crypto.blockedStoreIds,
    supportedCurrencies: Array.isArray(incoming.supportedCurrencies)
      ? incoming.supportedCurrencies.map(String)
      : DEFAULT_PAYMENTS_CONFIG.providers.platform_crypto.supportedCurrencies,
  };
  if (typeof provider.feePercent === 'number') provider.feePercent = clampRate(provider.feePercent);
  if (typeof provider.minAmount === 'number' && provider.minAmount < 0) provider.minAmount = 0;
  return { modes, fees, providers: { platform_crypto: provider } };
}

function redactProvider(p: PlatformCryptoProvider) {
  return {
    ...p,
    apiKey: p.apiKey ? '••••••••' : '',
    ipnSecret: p.ipnSecret ? '••••••••' : '',
    hasApiKey: Boolean(p.apiKey),
    hasIpnSecret: Boolean(p.ipnSecret),
  };
}

@Injectable()
export class PlatformPaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platform: PlatformService,
    @Inject(forwardRef(() => PlansService)) private readonly plans: PlansService,
    private readonly audit: AuditService,
    private readonly flags: FeatureFlagsService,
  ) {}

  async getConfig(): Promise<PaymentsPlatformConfig> {
    const value = await this.platform.get();
    return mergeConfig((value as { payments?: unknown }).payments);
  }

  async publicConfig() {
    const cfg = await this.getConfig();
    return {
      modes: cfg.modes,
      fees: cfg.fees,
      providers: {
        platform_crypto: redactProvider(cfg.providers.platform_crypto),
      },
      webhookUrl: this.webhookUrl(),
    };
  }

  async getForSuper(actorUserId: string) {
    await this.platform.requireSuper(actorUserId);
    return this.publicConfig();
  }

  webhookUrl() {
    const base = (process.env.PUBLIC_API_URL || process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    return `${base}/api/webhooks/nowpayments`;
  }

  runtimeCredentials(cfg?: PaymentsPlatformConfig) {
    const provider = (cfg || DEFAULT_PAYMENTS_CONFIG).providers.platform_crypto;
    return {
      apiKey: decryptSecret(provider.apiKey) || '',
      ipnSecret: decryptSecret(provider.ipnSecret) || '',
      testMode: Boolean(provider.testMode),
      enabled: provider.enabled !== false,
    };
  }

  async patch(actorUserId: string, body: Record<string, unknown>) {
    await this.platform.requireSuper(actorUserId);
    const current = await this.getConfig();
    const next = mergeConfig({
      modes: { ...current.modes, ...((body.modes as object) || {}) },
      fees: { ...current.fees, ...((body.fees as object) || {}) },
      providers: {
        platform_crypto: {
          ...current.providers.platform_crypto,
          ...(((body.providers as { platform_crypto?: object }) || {}).platform_crypto || {}),
        },
      },
    });

    const incomingProvider = ((body.providers as { platform_crypto?: Record<string, unknown> }) || {})
      .platform_crypto;
    if (incomingProvider) {
      if (typeof incomingProvider.apiKey === 'string' && incomingProvider.apiKey && incomingProvider.apiKey !== '••••••••') {
        next.providers.platform_crypto.apiKey = encryptSecret(incomingProvider.apiKey);
      } else {
        next.providers.platform_crypto.apiKey = current.providers.platform_crypto.apiKey;
      }
      if (
        typeof incomingProvider.ipnSecret === 'string' &&
        incomingProvider.ipnSecret &&
        incomingProvider.ipnSecret !== '••••••••'
      ) {
        next.providers.platform_crypto.ipnSecret = encryptSecret(incomingProvider.ipnSecret);
      } else {
        next.providers.platform_crypto.ipnSecret = current.providers.platform_crypto.ipnSecret;
      }
      if (incomingProvider.feePercent === null || incomingProvider.feePercent === '') {
        delete next.providers.platform_crypto.feePercent;
      }
    }

    const value = await this.platform.get();
    const stored = { ...value, payments: next };
    await this.prisma.platformSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', value: stored as object },
      update: { value: stored as Prisma.InputJsonValue },
    });
    await this.audit.log({
      actorUserId,
      action: 'payments.platform.configure',
      entityType: 'PlatformSettings',
      entityId: 'default',
      before: {
        modes: current.modes,
        fees: current.fees,
        providerEnabled: current.providers.platform_crypto.enabled,
      },
      after: {
        modes: next.modes,
        fees: next.fees,
        providerEnabled: next.providers.platform_crypto.enabled,
      },
    });
    return this.publicConfig();
  }

  async testProvider(actorUserId: string) {
    await this.platform.requireSuper(actorUserId);
    const cfg = await this.getConfig();
    const creds = this.runtimeCredentials(cfg);
    return nowpaymentsPing(creds.apiKey, creds.testMode);
  }

  async recordWebhook(ok: boolean, reason?: string) {
    const current = await this.getConfig();
    current.providers.platform_crypto.lastWebhookAt = new Date().toISOString();
    current.providers.platform_crypto.lastWebhookOk = ok;
    current.providers.platform_crypto.lastWebhookReason = reason || (ok ? 'ok' : 'failed');
    const value = await this.platform.get();
    await this.prisma.platformSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', value: { ...value, payments: current } as object },
      update: { value: { ...value, payments: current } as Prisma.InputJsonValue },
    });
  }

  isSellerOwnedGateway(extensionId: string) {
    return (SELLER_OWNED_GATEWAY_IDS as readonly string[]).includes(extensionId);
  }

  isManualCrypto(extensionId: string) {
    return extensionId === SELLER_MANUAL_CRYPTO_ID;
  }

  filterExtensionForSeller(extension: { id: string }, cfg?: PaymentsPlatformConfig) {
    const modes = cfg?.modes || DEFAULT_PAYMENTS_CONFIG.modes;
    if (this.isSellerOwnedGateway(extension.id) && !modes.allowSellerOwnedGateways) return false;
    if (this.isManualCrypto(extension.id) && !modes.allowSellerCryptoWallet) return false;
    return true;
  }

  async sellerOptedIn(workspaceId: string) {
    const installed = await this.prisma.installedExtension.findUnique({
      where: { extensionId: PLATFORM_CRYPTO_ID },
    });
    if (!installed) return false;
    const row = await this.prisma.workspaceExtension.findUnique({
      where: {
        workspaceId_installedExtensionId: {
          workspaceId,
          installedExtensionId: installed.id,
        },
      },
    });
    return Boolean(row?.enabled);
  }

  async isPlatformCryptoAvailable(workspaceId: string): Promise<{ ok: boolean; reason?: string }> {
    const cryptoFlag = await this.flags.hasFeature('crypto_payments', { workspaceId });
    if (!cryptoFlag) return { ok: false, reason: 'feature_disabled' };

    const cfg = await this.getConfig();
    if (!cfg.modes.neoPaymentsEnabled) return { ok: false, reason: 'neo_payments_off' };
    const provider = cfg.providers.platform_crypto;
    if (!provider.enabled) return { ok: false, reason: 'provider_disabled' };
    if (!decryptSecret(provider.apiKey)) return { ok: false, reason: 'missing_credentials' };
    if ((provider.blockedStoreIds || []).includes(workspaceId)) return { ok: false, reason: 'store_blocked' };

    const entitlements = await this.plans.getWorkspaceEntitlements(workspaceId);
    const plans = provider.eligiblePlanCodes || [];
    if (plans.length && !plans.includes(entitlements.planCode)) {
      return { ok: false, reason: 'plan_not_eligible' };
    }
    const entitled =
      entitlements.features.neo_payments === true ||
      entitlements.features.platform_collected_payments === true;
    if (!entitled) return { ok: false, reason: 'plan_entitlement' };

    if (!(await this.sellerOptedIn(workspaceId))) return { ok: false, reason: 'seller_opt_in' };
    return { ok: true };
  }

  async assertCheckoutMethod(workspaceId: string, method: string, amount: number) {
    const cfg = await this.getConfig();
    if (method === PLATFORM_CRYPTO_METHOD) {
      const avail = await this.isPlatformCryptoAvailable(workspaceId);
      if (!avail.ok) {
        throw new BadRequestException(
          avail.reason === 'seller_opt_in'
            ? 'Neo Store Crypto is not offered by this store'
            : 'Neo Store Crypto is not available',
        );
      }
      const provider = cfg.providers.platform_crypto;
      if (provider.minAmount && amount < provider.minAmount) {
        throw new BadRequestException(`Minimum amount is ${provider.minAmount}`);
      }
      if (provider.maxAmount && amount > provider.maxAmount) {
        throw new BadRequestException(`Maximum amount is ${provider.maxAmount}`);
      }
      return;
    }
    if ((method === 'cryptomus' || method === 'nowpayments') && !cfg.modes.allowSellerOwnedGateways) {
      throw new BadRequestException('Seller-owned gateways are disabled by the platform');
    }
    if (method === 'manual_crypto' && !cfg.modes.allowSellerCryptoWallet) {
      throw new BadRequestException('Seller crypto wallets are disabled by the platform');
    }
  }

  async decorateCheckoutMethods<
    T extends { method: string; gatewayId?: string; name?: string; configured?: boolean },
  >(workspaceId: string, methods: T[]): Promise<T[]> {
    const cfg = await this.getConfig();
    const out: T[] = [];
    for (const m of methods) {
      const gid = m.gatewayId || '';
      if (gid === PLATFORM_CRYPTO_ID || m.method === PLATFORM_CRYPTO_METHOD) {
        const avail = await this.isPlatformCryptoAvailable(workspaceId);
        if (!avail.ok) continue;
        out.push({
          ...m,
          method: PLATFORM_CRYPTO_METHOD,
          name: 'Crypto checkout',
          configured: true,
        });
        continue;
      }
      if (this.isSellerOwnedGateway(gid) && !cfg.modes.allowSellerOwnedGateways) continue;
      if (this.isManualCrypto(gid) && !cfg.modes.allowSellerCryptoWallet) continue;
      out.push(m);
    }
    return out;
  }

  async sellerWorkspaceContext(workspaceId: string) {
    const cfg = await this.getConfig();
    const avail = await this.isPlatformCryptoAvailable(workspaceId);
    return {
      modes: cfg.modes,
      platformCrypto: {
        id: PLATFORM_CRYPTO_ID,
        available: avail.ok || avail.reason === 'seller_opt_in',
        offered: avail.ok,
        reason: avail.reason,
        configuredByPlatform: Boolean(decryptSecret(cfg.providers.platform_crypto.apiKey)),
      },
    };
  }
}
