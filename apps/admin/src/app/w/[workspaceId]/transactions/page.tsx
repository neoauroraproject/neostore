'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button, Card, EmptyState, PageHeader, Skeleton, StatusBadge, Table, TBody, Td, Th, THead, Tr } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

export default function TransactionsPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [orders, setOrders] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.token) return;
    api<any[]>(workspacePath(workspaceId, '/orders'), { token: session.token })
      .then((d) => setOrders(Array.isArray(d) ? d.slice(0, 50) : []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [session?.token, workspaceId]);

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Finance"
        title="Transactions"
        description="Order money movements for this workspace (sourced from orders — dedicated ledger later)."
        actions={
          <Link href={`/w/${workspaceId}/wallet`}>
            <Button variant="secondary" size="sm">
              Wallet
            </Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={220} radius={16} /> : null}
      {error ? (
        <EmptyState icon="alert" title="Could not load transactions" description={error} />
      ) : null}
      {!loading && !error && !orders.length ? (
        <EmptyState icon="credit" title="No transactions yet" description="Paid orders will appear here." />
      ) : null}
      {!loading && orders.length ? (
        <Card padding={0}>
          <Table>
            <THead>
              <Th>Order</Th>
              <Th>Status</Th>
              <Th>Amount</Th>
              <Th>When</Th>
            </THead>
            <TBody>
              {orders.map((o) => (
                <Tr key={o.id}>
                  <Td>
                    <Link href={`/w/${workspaceId}/orders/${o.id}`} style={{ fontWeight: 600 }}>
                      {o.trackingCode || o.code || o.id.slice(0, 8)}
                    </Link>
                  </Td>
                  <Td>
                    <StatusBadge status={String(o.status || 'pending')} />
                  </Td>
                  <Td>
                    {o.amount} {o.currency || 'USD'}
                  </Td>
                  <Td style={{ color: 'var(--ns-muted)' }}>
                    {o.createdAt ? new Date(o.createdAt).toLocaleString() : '—'}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Card>
      ) : null}
    </SellerShell>
  );
}
