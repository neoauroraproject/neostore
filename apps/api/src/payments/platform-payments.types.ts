export const PLATFORM_CRYPTO_ID = 'neostore.payment.platform_crypto';
export const PLATFORM_CRYPTO_METHOD = 'platform_crypto';
export const SELLER_NOWPAYMENTS_ID = 'neostore.payment.nowpayments';
export const SELLER_CRYPTOMUS_ID = 'neostore.payment.cryptomus';
export const SELLER_MANUAL_CRYPTO_ID = 'neostore.payment.manual_crypto';

export const SELLER_OWNED_GATEWAY_IDS = [SELLER_CRYPTOMUS_ID, SELLER_NOWPAYMENTS_ID] as const;

export type FeeSource = 'store' | 'plan' | 'provider' | 'global';

export type FeeSnapshot = {
  ruleId: string;
  source: FeeSource;
  rate: number;
  feeBps: number;
  feeFixed: number;
  commission: number;
  net: number;
  appliedAt: string;
};

export type PaymentModes = {
  neoPaymentsEnabled: boolean;
  allowSellerOwnedGateways: boolean;
  allowSellerCryptoWallet: boolean;
};

export type PlatformCryptoProvider = {
  id: 'platform_crypto';
  adapter: 'nowpayments';
  enabled: boolean;
  testMode: boolean;
  apiKey?: string;
  ipnSecret?: string;
  minAmount?: number;
  maxAmount?: number;
  supportedCurrencies?: string[];
  feePercent?: number;
  eligiblePlanCodes?: string[];
  blockedStoreIds?: string[];
  lastWebhookAt?: string;
  lastWebhookOk?: boolean;
  lastWebhookReason?: string;
};

export type PaymentsPlatformConfig = {
  modes: PaymentModes;
  fees: {
    globalPercent: number;
  };
  providers: {
    platform_crypto: PlatformCryptoProvider;
  };
};

export const DEFAULT_PAYMENTS_CONFIG: PaymentsPlatformConfig = {
  modes: {
    neoPaymentsEnabled: false,
    allowSellerOwnedGateways: true,
    allowSellerCryptoWallet: true,
  },
  fees: {
    globalPercent: 0.1,
  },
  providers: {
    platform_crypto: {
      id: 'platform_crypto',
      adapter: 'nowpayments',
      enabled: false,
      testMode: true,
      minAmount: 0,
      supportedCurrencies: ['USD', 'USDT'],
      eligiblePlanCodes: [],
      blockedStoreIds: [],
    },
  },
};

export function clampRate(n: number, fallback = 0.1) {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function roundMoney(n: number) {
  return Math.round(n * 10000) / 10000;
}

export function snapshotFromRate(
  source: FeeSource,
  rate: number,
  amount: number,
  extras?: { planCode?: string; providerId?: string },
): FeeSnapshot {
  const r = clampRate(rate, 0);
  const commission = roundMoney(amount * r);
  const ruleId =
    source === 'store'
      ? 'store.commissionOverride'
      : source === 'plan'
        ? `plan.${extras?.planCode || 'unknown'}.transaction_fee`
        : source === 'provider'
          ? `provider.${extras?.providerId || 'platform_crypto'}`
          : 'global.default';
  return {
    ruleId,
    source,
    rate: r,
    feeBps: Math.round(r * 10000),
    feeFixed: 0,
    commission,
    net: roundMoney(amount - commission),
    appliedAt: new Date().toISOString(),
  };
}
