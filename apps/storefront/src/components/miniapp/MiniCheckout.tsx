'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getApiBase,
  formatMoney,
  payeeHasInfo,
  resolveCheckoutMethods,
  type CheckoutMethod,
  type PublicCatalog,
  type PublicProduct,
} from '@/lib/catalog';
import { getCustomerSession, getCustomerToken } from '@/lib/customer-session';
import { getWebApp, haptic, miniAppPath } from '@/lib/telegram-webapp';
import { useMiniApp } from './MiniAppProvider';

const LABELS: Record<string, string> = {
  balance: 'Wallet',
  manual_bank: 'Bank / card',
  manual_crypto: 'Manual crypto',
  cryptomus: 'Cryptomus',
  nowpayments: 'NOWPayments',
  telegram_stars: 'Telegram Stars',
  platform_crypto: 'Crypto checkout',
};

export function MiniProductDetail({
  catalog,
  product,
}: {
  catalog: PublicCatalog;
  product: PublicProduct;
}) {
  const router = useRouter();
  const slug = catalog.store.slug;
  const price = formatMoney(product, catalog.store.defaultCurrency || 'USD');

  useEffect(() => {
    const wa = getWebApp();
    const mb = wa?.MainButton;
    if (!mb) return;
    const go = () => {
      haptic('light');
      router.push(miniAppPath(slug, `/checkout?product=${product.id}`));
    };
    mb.setText(`Buy · ${price}`);
    mb.show();
    mb.enable();
    mb.onClick(go);
    return () => {
      try {
        mb.offClick(go);
        mb.hide();
      } catch {
        /* ignore */
      }
    };
  }, [price, product.id, router, slug]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div
        style={{
          borderRadius: 20,
          aspectRatio: '4 / 3',
          background: product.imageUrl
            ? `center/cover no-repeat url(${product.imageUrl})`
            : 'linear-gradient(145deg, color-mix(in srgb, var(--tma-accent) 30%, transparent), color-mix(in srgb, var(--tma-cta) 20%, transparent))',
          border: '1px solid var(--tma-border)',
        }}
      />
      <div>
        <h1 className="tma-section-title" style={{ marginBottom: 6 }}>
          {product.name}
        </h1>
        <div style={{ fontWeight: 800, fontSize: 20, color: 'var(--tma-accent)' }}>{price}</div>
      </div>
      {product.description ? (
        <p className="tma-muted" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
          {product.description}
        </p>
      ) : null}
      <button
        type="button"
        className="tma-cta"
        onClick={() => {
          haptic('light');
          router.push(miniAppPath(slug, `/checkout?product=${product.id}`));
        }}
      >
        Continue to checkout
      </button>
    </div>
  );
}

export function MiniCheckout({
  catalog,
  product,
}: {
  catalog: PublicCatalog;
  product: PublicProduct;
}) {
  const router = useRouter();
  const { authenticated } = useMiniApp();
  const session = getCustomerSession();
  const customerToken = getCustomerToken() || session;
  const methods = useMemo(
    () => resolveCheckoutMethods(catalog, Boolean(customerToken || session)),
    [catalog, customerToken, session],
  );
  const [paymentMethod, setPaymentMethod] = useState(methods[0]?.method || '');
  const [receiptText, setReceiptText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const selected = methods.find((m) => m.method === paymentMethod) || methods[0];
  const price = formatMoney(product, catalog.store.defaultCurrency || 'USD');
  const slug = catalog.store.slug;

  useEffect(() => {
    if (!paymentMethod && methods[0]) setPaymentMethod(methods[0].method);
  }, [methods, paymentMethod]);

  async function submit() {
    if (!customerToken && !session) {
      setError('Open from the Telegram bot to sign in automatically.');
      haptic('error');
      return;
    }
    if (!paymentMethod) {
      setError('Choose a payment method.');
      return;
    }
    setLoading(true);
    setError('');
    const wa = getWebApp();
    wa?.MainButton?.showProgress?.(false);
    try {
      const res = await fetch(`${getApiBase()}/public/${encodeURIComponent(slug)}/order`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          configName: 'telegram',
          name: 'Telegram buyer',
          email: `tg-${Date.now()}@telegram.local`,
          paymentMethod,
          receiptText: receiptText || undefined,
          currency: catalog.store.defaultCurrency || 'USD',
          customerToken: customerToken || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || json.error || 'Checkout failed');
      haptic('success');
      const payUrl = json.paymentUrl || json.paymentIntent?.checkoutUrl || json.intent?.url;
      if (payUrl && typeof payUrl === 'string') {
        window.location.href = payUrl;
        return;
      }
      const code = json.trackingCode || json.order?.trackingCode || json.id;
      router.push(miniAppPath(slug, `/orders${code ? `?focus=${encodeURIComponent(code)}` : ''}`));
    } catch (e: any) {
      setError(e?.message || 'Checkout failed');
      haptic('error');
    } finally {
      setLoading(false);
      wa?.MainButton?.hideProgress?.();
    }
  }

  useEffect(() => {
    const wa = getWebApp();
    const mb = wa?.MainButton;
    if (!mb) return;
    const onClick = () => void submit();
    mb.setText(loading ? 'Placing order…' : `Pay · ${price}`);
    if (loading) mb.showProgress(false);
    else {
      mb.hideProgress();
      mb.enable();
    }
    mb.show();
    mb.onClick(onClick);
    return () => {
      try {
        mb.offClick(onClick);
        mb.hide();
        mb.hideProgress();
      } catch {
        /* ignore */
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, price, paymentMethod, receiptText, session]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div>
        <h1 className="tma-section-title">Checkout</h1>
        <p className="tma-muted" style={{ margin: 0 }}>
          {product.name} · {price}
        </p>
        {!authenticated && !session ? (
          <p className="tma-muted" style={{ marginTop: 8 }}>
            Not signed in yet — open this Mini App from your store bot.
          </p>
        ) : null}
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>Payment</div>
        {methods.map((m) => (
          <MethodRow
            key={m.method}
            method={m}
            selected={paymentMethod === m.method}
            onSelect={() => {
              haptic('select');
              setPaymentMethod(m.method);
            }}
          />
        ))}
        {!methods.length ? <p className="tma-muted">No payment methods configured.</p> : null}
      </div>

      {selected && selected.payee && payeeHasInfo(selected.payee) ? <PayeeBox method={selected} /> : null}

      {(selected?.method === 'manual_bank' || selected?.method === 'manual_crypto') && (
        <label style={{ display: 'grid', gap: 6 }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>Receipt note</span>
          <textarea
            value={receiptText}
            onChange={(e) => setReceiptText(e.target.value)}
            rows={3}
            placeholder="Transfer reference / tx id"
            style={{
              borderRadius: 14,
              border: '1px solid var(--tma-border)',
              padding: 12,
              font: 'inherit',
              background: 'var(--tma-surface)',
              color: 'var(--tma-ink)',
              minHeight: 88,
            }}
          />
        </label>
      )}

      {error ? (
        <div className="tma-banner" role="alert">
          {error}
        </div>
      ) : null}

      <button type="button" className="tma-cta" disabled={loading} onClick={() => void submit()}>
        {loading ? 'Placing order…' : `Pay · ${price}`}
      </button>
    </div>
  );
}

function MethodRow({
  method,
  selected,
  onSelect,
}: {
  method: CheckoutMethod;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        padding: '12px 14px',
        borderRadius: 14,
        border: selected ? '2px solid var(--tma-accent)' : '1px solid var(--tma-border)',
        background: selected
          ? 'color-mix(in srgb, var(--tma-accent) 10%, var(--tma-surface))'
          : 'var(--tma-surface)',
        color: 'var(--tma-ink)',
        font: 'inherit',
        fontWeight: 600,
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <span
        style={{
          width: 18,
          height: 18,
          borderRadius: '50%',
          border: `2px solid ${selected ? 'var(--tma-accent)' : 'var(--tma-muted)'}`,
          boxShadow: selected ? 'inset 0 0 0 4px var(--tma-accent)' : undefined,
          flexShrink: 0,
        }}
      />
      {method.name || LABELS[method.method] || method.method}
    </button>
  );
}

function PayeeBox({ method }: { method: CheckoutMethod }) {
  const payee = method.payee;
  const rows: { label: string; value: string }[] = [];
  if (payee?.bankName) rows.push({ label: 'Bank', value: payee.bankName });
  if (payee?.accountName) rows.push({ label: 'Account', value: payee.accountName });
  if (payee?.cardNumber) rows.push({ label: 'Card', value: payee.cardNumber });
  if (payee?.accountNumber) rows.push({ label: 'Account no.', value: payee.accountNumber });
  if (payee?.iban) rows.push({ label: 'IBAN', value: payee.iban });
  if (payee?.walletAddress) rows.push({ label: 'Wallet', value: payee.walletAddress });
  if (payee?.network) rows.push({ label: 'Network', value: payee.network });
  if (payee?.instructions) rows.push({ label: 'Notes', value: payee.instructions });
  if (!rows.length) return null;
  return (
    <div
      style={{
        padding: 14,
        borderRadius: 16,
        border: '1px solid var(--tma-border)',
        background: 'var(--tma-surface)',
        display: 'grid',
        gap: 10,
      }}
    >
      <strong style={{ fontSize: 13 }}>Pay to</strong>
      {rows.map((r) => (
        <div key={r.label}>
          <div className="tma-muted" style={{ fontSize: 11, fontWeight: 700 }}>
            {r.label}
          </div>
          <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>{r.value}</div>
        </div>
      ))}
    </div>
  );
}
