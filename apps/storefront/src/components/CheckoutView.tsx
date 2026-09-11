'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, EmptyState, Icon, Input, PageHeader, Skeleton } from '@neostore/ui';
import { ShopChrome } from '@/components/ShopChrome';
import {
  getApiBase,
  configuredSlug,
  fetchCatalog,
  formatMoney,
  payeeHasInfo,
  resolveCheckoutMethods,
  type CheckoutMethod,
  type PublicCatalog,
  type PublicProduct,
} from '@/lib/catalog';
import { getCustomerSession } from '@/lib/customer-session';

const LABELS: Record<string, string> = {
  balance: 'Wallet balance',
  manual_bank: 'Bank transfer',
  manual_crypto: 'Manual crypto',
  cryptomus: 'Cryptomus',
  nowpayments: 'NOWPayments',
  platform_crypto: 'Crypto checkout',
};

function methodLabel(m: CheckoutMethod) {
  return m.name || LABELS[m.method] || m.method.replace(/_/g, ' ');
}

function PayeePanel({ method }: { method: CheckoutMethod }) {
  const payee = method.payee;
  const rows: { label: string; value: string }[] = [];
  if (payee?.bankName) rows.push({ label: 'Bank', value: payee.bankName });
  if (payee?.accountName) rows.push({ label: 'Account holder', value: payee.accountName });
  if (payee?.cardNumber) rows.push({ label: 'Card number', value: payee.cardNumber });
  if (payee?.accountNumber) rows.push({ label: 'Account number', value: payee.accountNumber });
  if (payee?.iban) rows.push({ label: 'IBAN / Sheba', value: payee.iban });
  if (payee?.walletAddress) rows.push({ label: 'Wallet address', value: payee.walletAddress });
  if (payee?.network) rows.push({ label: 'Network', value: payee.network });
  if (payee?.asset) rows.push({ label: 'Asset', value: payee.asset });
  if (payee?.instructions) rows.push({ label: 'Instructions', value: payee.instructions });

  return (
    <div
      style={{
        padding: 14,
        borderRadius: 12,
        border: '1px solid var(--ns-border)',
        background: 'var(--ns-surface-sunken)',
        display: 'grid',
        gap: 10,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 13 }}>
        {method.method === 'manual_bank' ? 'Transfer to this account' : 'Pay to this account'}
      </div>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.label} style={{ display: 'grid', gap: 2 }}>
            <div style={{ fontSize: 11, color: 'var(--ns-muted)', fontWeight: 600 }}>{r.label}</div>
            <div style={{ fontSize: 14, fontWeight: 600, wordBreak: 'break-word' }}>{r.value}</div>
          </div>
        ))
      ) : (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
          Seller has not published payee details yet. You can still leave a receipt note after you
          transfer using details they shared elsewhere.
        </p>
      )}
    </div>
  );
}

export function CheckoutClient({
  catalog,
  product,
  isPrimary,
}: {
  catalog: PublicCatalog;
  product: PublicProduct;
  isPrimary: boolean;
}) {
  const router = useRouter();
  const store = catalog.store;
  const session = typeof window !== 'undefined' ? getCustomerSession() : '';
  const customerToken =
    typeof window !== 'undefined' ? localStorage.getItem('ns_customer_token') || session || '' : '';
  const methods = useMemo(
    () => resolveCheckoutMethods(catalog, Boolean(customerToken)),
    [catalog, customerToken],
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(methods[0]?.method || '');
  const [receiptText, setReceiptText] = useState('');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [payeeShown, setPayeeShown] = useState(false);

  const base = isPrimary ? '' : `/${store.slug}`;
  const selected = methods.find((m) => m.method === paymentMethod) || methods[0];
  const isManual =
    selected?.method === 'manual_bank' || selected?.method === 'manual_crypto';
  const isBalance = selected?.method === 'balance';
  const priceLabel = formatMoney(product, store.defaultCurrency);
  const currency = store.defaultCurrency || 'USD';
  const hasPayee = payeeHasInfo(selected?.payee);
  const emailOk = Boolean(email.trim());
  const receiptOk = Boolean(receiptText.trim());
  const manualReady = !isManual || hasPayee || (receiptOk && payeeShown);
  const noMethods = methods.length === 0;

  useEffect(() => {
    if (methods.length && !methods.some((m) => m.method === paymentMethod)) {
      setPaymentMethod(methods[0].method);
    }
  }, [methods, paymentMethod]);

  useEffect(() => {
    if (isManual) setPayeeShown(true);
  }, [isManual, selected?.method]);

  useEffect(() => {
    if (!customerToken) {
      setWalletBalance(null);
      return;
    }
    fetch(
      `${getApiBase()}/public/${encodeURIComponent(store.slug)}/wallet/balance?customerToken=${encodeURIComponent(customerToken)}&currency=${encodeURIComponent(currency)}`,
    )
      .then((r) => r.json())
      .then((d) => setWalletBalance(typeof d.balance === 'number' ? d.balance : null))
      .catch(() => setWalletBalance(null));
  }, [customerToken, store.slug, currency]);

  async function submit() {
    if (noMethods || !selected) {
      setError('No payment methods available');
      return;
    }
    if (!emailOk) {
      setError('Email is required');
      return;
    }
    if (isManual && !manualReady) {
      setError('Review payee details or add a receipt note before confirming');
      return;
    }
    if (isBalance && walletBalance != null && walletBalance < Number(product.priceUsd || 0)) {
      setError('Insufficient wallet balance');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${getApiBase()}/public/${encodeURIComponent(store.slug)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          configName: name.trim() || 'customer',
          name: name.trim() || 'Customer',
          email: email.trim(),
          paymentMethod: selected.method,
          receiptText: isManual ? receiptText.trim() || undefined : undefined,
          currency,
          customerToken: customerToken || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(typeof data.message === 'string' ? data.message : 'Checkout failed');
        return;
      }
      setResult(data);
      const code = data.trackingCode || data.order?.trackingCode;
      if (code && !(data.paymentUrl || data.paymentIntent?.checkoutUrl)) {
        router.push(`/checkout/status?code=${encodeURIComponent(code)}`);
      }
    } catch (e: any) {
      setError(e?.message || 'Network error');
    } finally {
      setLoading(false);
    }
  }

  const payUrl = result?.paymentUrl || result?.paymentIntent?.checkoutUrl || result?.intent?.url;
  const insufficient = isBalance && walletBalance != null && walletBalance < Number(product.priceUsd || 0);
  const confirmDisabled = loading || insufficient || noMethods || !emailOk || !manualReady;

  if (result) {
    return (
      <ShopChrome storeTitle={store.title} storeSlug={isPrimary ? '' : store.slug}>
        <div className="ns-container" style={{ paddingTop: 28, maxWidth: 640 }}>
          <Card padding={24}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Icon name="check" size={20} />
              <strong>Order placed</strong>
            </div>
            <p style={{ margin: '0 0 8px' }}>
              Tracking:{' '}
              <Link
                href={`/track/${result.trackingCode || result.order?.trackingCode}`}
                style={{ color: 'var(--ns-accent)', fontWeight: 700 }}
              >
                {result.trackingCode || result.order?.trackingCode || '—'}
              </Link>
            </p>
            {result.waitForSeller ? (
              <p style={{ margin: '0 0 12px', color: 'var(--ns-muted)', fontSize: 14 }}>
                Manual delivery — seller has ~{result.slaMinutes || 60} minutes to fulfill.
              </p>
            ) : null}
            {payUrl ? (
              <p style={{ margin: '0 0 12px' }}>
                <a href={payUrl} style={{ color: 'var(--ns-accent)', fontWeight: 600 }}>
                  Open payment link
                </a>
              </p>
            ) : null}
            {result?.paymentIntent?.method === 'platform_crypto' || result?.order?.payment?.method === 'platform_crypto' ? (
              <p style={{ margin: '0 0 12px', color: 'var(--ns-muted)', fontSize: 14 }}>
                After you pay, this order waits for network confirmation. It is approved automatically — no receipt upload.
              </p>
            ) : null}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link href={`/checkout/status?code=${result.trackingCode || result.order?.trackingCode}`}>
                <Button>Payment status</Button>
              </Link>
              <Link href={`/track/${result.trackingCode || result.order?.trackingCode}`}>
                <Button variant="secondary">Track order</Button>
              </Link>
            </div>
          </Card>
        </div>
      </ShopChrome>
    );
  }

  return (
    <ShopChrome storeTitle={store.title} storeSlug={isPrimary ? '' : store.slug}>
      <div className="ns-container" style={{ paddingTop: 28, maxWidth: 640 }}>
        <Link
          href={isPrimary ? `/p/${product.id}` : `${base}/p/${product.id}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ns-muted)', marginBottom: 16, fontSize: 14 }}
        >
          <Icon name="chevron" size={16} style={{ transform: 'rotate(180deg)' }} />
          Back to product
        </Link>
        <PageHeader eyebrow="Checkout" title="Confirm purchase" description="One step — product, payment, done." />

        {noMethods ? (
          <EmptyState
            icon="wallet"
            title="Payments not configured"
            description="Ask the seller to turn on a payment method before you can complete this purchase."
            action={
              <Link href={isPrimary ? '/' : `/${store.slug}`}>
                <Button variant="secondary">Back to store</Button>
              </Link>
            }
          />
        ) : (
          <Card padding={24}>
            <div style={{ display: 'grid', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--ns-muted)', fontWeight: 600 }}>Product</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{product.name}</div>
                <div style={{ color: 'var(--ns-muted)', fontSize: 14 }}>{product.type}</div>
              </div>

              <div>
                <div style={{ fontSize: 12, color: 'var(--ns-muted)', fontWeight: 600 }}>Price</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{priceLabel}</div>
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                <label style={{ display: 'grid', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  Name (optional)
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                </label>
                <label style={{ display: 'grid', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  Email
                  <Input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    type="email"
                    required
                  />
                </label>
              </div>

              <div>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>Payment method</div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {methods.map((m) => (
                    <button
                      key={m.method}
                      type="button"
                      onClick={() => setPaymentMethod(m.method)}
                      style={{
                        textAlign: 'left',
                        padding: 14,
                        borderRadius: 12,
                        border: `1px solid ${paymentMethod === m.method ? 'var(--ns-ink)' : 'var(--ns-border)'}`,
                        background:
                          paymentMethod === m.method ? 'var(--ns-surface-sunken)' : 'var(--ns-surface-elevated)',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {methodLabel(m)}
                    </button>
                  ))}
                </div>
              </div>

              {customerToken ? (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--ns-surface-sunken)',
                    fontSize: 14,
                  }}
                >
                  Wallet balance:{' '}
                  <strong>
                    {walletBalance == null ? '…' : `${walletBalance} ${currency}`}
                  </strong>
                </div>
              ) : null}

              {isManual && selected ? <PayeePanel method={selected} /> : null}

              {isManual ? (
                <label style={{ display: 'grid', gap: 6, fontWeight: 600, fontSize: 13 }}>
                  Receipt / payment note{hasPayee ? ' (optional)' : ''}
                  <Input
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder="Transaction id or bank transfer note"
                  />
                </label>
              ) : null}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 8,
                  borderTop: '1px solid var(--ns-border)',
                }}
              >
                <span style={{ fontWeight: 600 }}>Final amount</span>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{priceLabel}</span>
              </div>

              {insufficient ? (
                <p style={{ color: 'var(--ns-danger)', margin: 0 }}>
                  Insufficient wallet balance for this purchase.
                </p>
              ) : null}
              {error ? <p style={{ color: 'var(--ns-danger)', margin: 0 }}>{error}</p> : null}

              <Button onClick={submit} disabled={confirmDisabled}>
                {loading ? 'Confirming…' : 'Confirm purchase'}
              </Button>
            </div>
          </Card>
        )}
      </div>
    </ShopChrome>
  );
}

export default function CheckoutLoader({ isPrimary = true, slug }: { isPrimary?: boolean; slug?: string }) {
  const search = useSearchParams();
  const productId = search.get('productId') || '';
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const s = slug || configuredSlug() || undefined;
    fetchCatalog(s)
      .then(setCatalog)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <main className="ns-container" style={{ paddingTop: 48 }}>
        <Skeleton height={220} radius={16} />
      </main>
    );
  }
  if (error || !catalog) {
    return (
      <main className="ns-container" style={{ paddingTop: 48 }}>
        <EmptyState title="Checkout unavailable" description={error || 'Store not found'} />
      </main>
    );
  }
  const product = catalog.products.find((p) => p.id === productId);
  if (!product) {
    return (
      <ShopChrome storeTitle={catalog.store.title} storeSlug={isPrimary ? '' : catalog.store.slug}>
        <div className="ns-container" style={{ paddingTop: 48 }}>
          <EmptyState
            icon="bag"
            title="Product missing"
            description="Choose a product from the catalog first."
            action={
              <Link href={isPrimary ? '/' : `/${catalog.store.slug}`}>
                <Button>Browse</Button>
              </Link>
            }
          />
        </div>
      </ShopChrome>
    );
  }
  return <CheckoutClient catalog={catalog} product={product} isPrimary={isPrimary} />;
}
