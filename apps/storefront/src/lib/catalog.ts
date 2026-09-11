function serverApiBase(): string {
  return (
    process.env.INTERNAL_API_URL ||
    process.env.API_URL ||
    // Docker Compose service name
    'http://api:4100/api'
  );
}

/** Browser uses relative /api (via Caddy). Server must use an absolute URL. */
export function getApiBase(): string {
  if (typeof window === 'undefined') {
    const pub = process.env.NEXT_PUBLIC_API_URL;
    if (pub && /^https?:\/\//i.test(pub)) return pub.replace(/\/$/, '');
    return serverApiBase().replace(/\/$/, '');
  }
  return (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');
}

/** @deprecated Prefer getApiBase() — absolute on server, relative in browser */
export const API_BASE = '/api';

export type PublicStore = {
  title: string;
  slug: string;
  description?: string | null;
  defaultCurrency?: string;
  paymentConfig?: unknown;
  homepageConfig?: unknown;
  branding?: { theme?: string; logoUrl?: string } | unknown;
  themeId?: string;
  theme?: {
    id?: string;
    version?: string;
    name?: string;
    config?: Record<string, unknown>;
    cssVars?: Record<string, string>;
    sections?: string[];
    layouts?: string[];
  };
  workspaceId?: string;
  cryptoAssets?: Array<{ id: string; symbol: string; network: string; label: string; rateToUsd?: number }>;
  fxBase?: string;
  googleAuthEnabled?: boolean;
  manualDeliverSlaMinutes?: number;
};

export type PublicProduct = {
  id: string;
  name: string;
  description?: string | null;
  type: string;
  priceUsd: number | string;
  priceToman?: number | string | null;
  featured?: boolean;
  imageUrl?: string | null;
  priceBase?: string;
  acceptedAssets?: string[] | unknown;
  typeFields?: Record<string, unknown>;
  categoryId?: string | null;
  category?: { id: string; name: string } | null;
  deliveryMode?: string;
  stockCount?: number;
  stockUnlimited?: boolean;
};

export type CheckoutPayee = {
  bankName?: string | null;
  accountName?: string | null;
  accountNumber?: string | null;
  cardNumber?: string | null;
  iban?: string | null;
  walletAddress?: string | null;
  network?: string | null;
  asset?: string | null;
  instructions?: string | null;
};

export type CheckoutMethod = {
  method: string;
  gatewayId?: string;
  name?: string;
  payee?: CheckoutPayee;
  configured?: boolean;
};

export type PublicCatalog = {
  store: PublicStore;
  categories: { id: string; name: string; description?: string | null; icon?: string | null }[];
  products: PublicProduct[];
  paymentGateways?: Array<{ id: string; name?: string; type?: string }>;
  checkoutMethods?: CheckoutMethod[];
};

export function configuredSlug(): string {
  return (process.env.STORE_SLUG || process.env.NEXT_PUBLIC_STORE_SLUG || '').trim();
}

export function storeOrigin(): string {
  return (
    process.env.STOREFRONT_PUBLIC_URL ||
    process.env.STOREFRONT_URL ||
    process.env.PUBLIC_WEB_URL ||
    process.env.PUBLIC_BASE_URL ||
    'http://localhost'
  ).replace(/\/$/, '');
}

export async function fetchCatalog(slug?: string): Promise<PublicCatalog> {
  const base = getApiBase();
  const path = slug ? `${base}/public/${encodeURIComponent(slug)}` : `${base}/public`;
  const res = await fetch(path, { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(typeof data?.message === 'string' ? data.message : 'Failed to load store');
  }
  return data as PublicCatalog;
}

export function formatMoney(product: PublicProduct, currency?: string) {
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'IRT' || cur === 'TOMAN') {
    const n = Number(product.priceToman || 0);
    return `${n.toLocaleString()} IRT`;
  }
  return `$${Number(product.priceUsd || 0).toFixed(2)}`;
}

function gatewayIdToMethod(id: string): string {
  if (id.endsWith('.cryptomus')) return 'cryptomus';
  if (id.endsWith('.nowpayments')) return 'nowpayments';
  if (id.endsWith('.platform_crypto')) return 'platform_crypto';
  if (id.endsWith('.manual_crypto')) return 'manual_crypto';
  if (id.endsWith('.manual_bank')) return 'manual_bank';
  return id.replace(/^neostore\.payment\./, '');
}

/** Resolve available checkout methods — never invents a default payment gateway. */
export function resolveCheckoutMethods(catalog: PublicCatalog, hasSession: boolean): CheckoutMethod[] {
  const byMethod = new Map<string, CheckoutMethod>();

  for (const m of catalog.checkoutMethods || []) {
    if (!m?.method) continue;
    byMethod.set(m.method, m);
  }

  if (!byMethod.size) {
    const cfg = (catalog.store.paymentConfig || {}) as { methods?: Record<string, boolean> };
    for (const [k, on] of Object.entries(cfg.methods || {})) {
      if (on) byMethod.set(k, { method: k, name: k.replace(/_/g, ' '), configured: true });
    }
    for (const g of catalog.paymentGateways || []) {
      const method = gatewayIdToMethod(g.id || '');
      if (!method) continue;
      if (!byMethod.has(method)) {
        byMethod.set(method, {
          method,
          gatewayId: g.id,
          name: g.name || method.replace(/_/g, ' '),
          configured: true,
        });
      }
    }
  }

  if (hasSession && !byMethod.has('balance')) {
    byMethod.set('balance', { method: 'balance', name: 'Wallet balance', configured: true });
  }

  return [...byMethod.values()];
}

export function payeeHasInfo(payee?: CheckoutPayee | null): boolean {
  if (!payee) return false;
  return Boolean(
    payee.bankName ||
      payee.accountName ||
      payee.accountNumber ||
      payee.cardNumber ||
      payee.iban ||
      payee.walletAddress ||
      payee.network ||
      payee.asset ||
      payee.instructions,
  );
}
