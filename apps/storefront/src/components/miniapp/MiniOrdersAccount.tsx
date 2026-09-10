'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getApiBase } from '@/lib/catalog';
import { getCustomerSession } from '@/lib/customer-session';
import { haptic } from '@/lib/telegram-webapp';

type OrderRow = {
  id: string;
  trackingCode: string;
  status: string;
  amount: number;
  currency: string;
  createdAt: string;
  product?: { name?: string } | null;
};

export function MiniOrders({ slug }: { slug: string }) {
  const search = useSearchParams();
  const focus = search.get('focus') || '';
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) {
      setLoading(false);
      setError('Sign in via Telegram to see your orders.');
      return;
    }
    fetch(`${getApiBase()}/customer/session`, {
      headers: { 'x-customer-session': session },
    })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.message || 'Failed to load orders');
        setOrders(j.orders || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (focus) haptic('success');
  }, [focus]);

  return (
    <div>
      <h1 className="tma-section-title">Orders</h1>
      <p className="tma-muted" style={{ marginTop: 0 }}>
        Same orders as the website account — tracked here in Telegram.
      </p>
      {loading ? <div className="tma-skeleton" /> : null}
      {error ? (
        <div className="tma-banner" role="alert">
          {error}
        </div>
      ) : null}
      <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
        {orders.map((o) => (
          <div
            key={o.id}
            className="tma-card"
            style={{
              padding: 14,
              cursor: 'default',
              outline: focus && focus === o.trackingCode ? '2px solid var(--tma-accent)' : undefined,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <strong style={{ fontSize: 14 }}>{o.product?.name || 'Order'}</strong>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--tma-accent)' }}>{o.status}</span>
            </div>
            <div className="tma-muted" style={{ marginTop: 6 }}>
              {o.trackingCode} · {o.currency} {Number(o.amount).toFixed(2)}
            </div>
          </div>
        ))}
        {!loading && !orders.length && !error ? (
          <p className="tma-muted">No orders yet. Browse the shop and buy something.</p>
        ) : null}
      </div>
    </div>
  );
}

export function MiniAccount({ storeTitle }: { storeTitle: string }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = getCustomerSession();
    if (!session) {
      setLoading(false);
      return;
    }
    fetch(`${getApiBase()}/customer/session`, {
      headers: { 'x-customer-session': session },
    })
      .then(async (r) => {
        const j = await r.json();
        if (r.ok) setName(j.customer?.name || j.customer?.telegram || '');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="tma-section-title">Account</h1>
      {loading ? <div className="tma-skeleton" style={{ height: 56 }} /> : null}
      <div className="tma-card" style={{ padding: 16, cursor: 'default' }}>
        <div style={{ fontWeight: 800, fontSize: 16 }}>{name || 'Telegram buyer'}</div>
        <p className="tma-muted" style={{ margin: '8px 0 0' }}>
          Signed in to {storeTitle}. Products, prices, and orders match the web store.
        </p>
      </div>
    </div>
  );
}
