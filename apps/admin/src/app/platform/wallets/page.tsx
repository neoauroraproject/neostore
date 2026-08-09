'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, EmptyState, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

export default function PlatformWalletsPage() {
  const [sellers, setSellers] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    (async () => {
      try {
        const list = await api<any[]>('/admin/platform/sellers', { token: s.token });
        setSellers(list || []);
        const finances = await Promise.all(
          (list || []).slice(0, 40).map(async (ws) => {
            const f = await api<any>(`/admin/platform/finance/workspaces/${ws.id}`, { token: s.token });
            return { ...ws, finance: f };
          }),
        );
        setRows(finances);
      } catch (e: any) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Wallets"
        description="Seller available balances across stores."
        actions={
          <Link href="/platform/settlements">
            <Button size="sm">Settlements</Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={180} radius={16} /> : null}
      {error ? (
        <Alert tone="danger" title="Error">
          {error}
        </Alert>
      ) : null}
      {!loading && !rows.length ? (
        <EmptyState icon="wallet" title="No wallets" description="Seller workspaces will appear here after approval." />
      ) : null}
      <div style={{ display: 'grid', gap: 12 }}>
        {rows.map((r) => (
          <Card key={r.id} padding={16}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <strong>{r.name}</strong>
                <div style={{ fontSize: 13, color: 'var(--ns-muted)' }}>{r.slug}</div>
              </div>
              <div style={{ display: 'flex', gap: 16, fontSize: 14 }}>
                <span>
                  Available balance <strong>{r.finance?.available ?? 0}</strong>
                </span>
                <span>
                  Pending <strong>{r.finance?.pending ?? 0}</strong>
                </span>
                <span>
                  Paid out <strong>{r.finance?.settled ?? 0}</strong>
                </span>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {!loading && sellers.length > rows.length ? (
        <p style={{ color: 'var(--ns-muted)', fontSize: 13 }}>Showing first {rows.length} workspaces.</p>
      ) : null}
    </>
  );
}
