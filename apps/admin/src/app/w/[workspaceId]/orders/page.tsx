'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button, Card, PageHeader, Select, StatusBadge } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { PageState } from '../../../../components/PageState';
import { api, workspacePath } from '../../../../lib/api';

export default function OrdersPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  function load() {
    if (!session?.token) return;
    setLoading(true);
    setError('');
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    api<any[]>(workspacePath(workspaceId, `/orders${q}`), { token: session.token })
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, workspaceId, status]);

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Sales"
        title="Orders"
        description="Review payments and fulfill deliveries."
      />
      <label style={{ display: 'grid', gap: 6, maxWidth: 280, marginBottom: 16, fontSize: 13, fontWeight: 600 }}>
        Status
        <Select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {['PendingPayment', 'Paid', 'Processing', 'Completed', 'Delivered', 'Cancelled'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </label>
      <PageState
        loading={loading}
        error={error}
        empty={!items.length}
        emptyIcon="orders"
        emptyTitle="No orders"
        emptyDescription="Orders will appear after checkout."
        onRetry={load}
      >
        <div style={{ display: 'grid', gap: 10 }}>
          {items.map((o) => (
            <Card key={o.id} padding={16}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>{o.trackingCode || o.id}</strong>
                  <p style={{ margin: '6px 0 0', color: 'var(--ns-muted)', fontSize: 13 }}>
                    {o.product?.name || 'Product'} · {o.amount} {o.currency}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <StatusBadge status={String(o.status)} />
                  <Link href={`/w/${workspaceId}/orders/${o.id}`}>
                    <Button size="sm" variant="secondary">
                      Open
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </PageState>
    </SellerShell>
  );
}
