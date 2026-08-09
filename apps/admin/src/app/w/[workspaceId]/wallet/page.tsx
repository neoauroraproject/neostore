'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Button, Card, EmptyState, PageHeader, Skeleton, Table, THead, Th, TBody, Tr, Td } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

function humanizeLedgerType(entry: { type?: string; meta?: any }) {
  const kind = entry.meta?.kind;
  if (kind === 'sale_gross' || kind === 'sale') return 'Sale';
  if (kind === 'platform_commission') return 'Fee';
  switch (entry.type) {
    case 'Commission':
      return 'Fee';
    case 'Settlement':
    case 'Withdrawal':
      return 'Payout';
    case 'Adjustment':
      return 'Adjustment';
    case 'Deposit':
      return 'Deposit';
    case 'Purchase':
      return 'Purchase';
    case 'Refund':
      return 'Refund';
    default:
      return entry.type || '—';
  }
}

export default function WalletPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.token) return;
    api(workspacePath(workspaceId, '/wallet/finance'), { token: session.token })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [session?.token, workspaceId]);

  const money = (n: number | undefined) =>
    typeof n === 'number' ? `${n.toFixed(2)} ${data?.currency || 'USD'}` : '—';

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Money"
        title="Wallet"
        description="What you’ve earned, what’s waiting, and what’s available after commission."
        actions={
          <Link href={`/w/${workspaceId}/settlements`}>
            <Button size="sm" variant="secondary">
              Settlement history
            </Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={140} radius={16} /> : null}
      {error ? <EmptyState icon="alert" title="Could not load wallet" description={error} /> : null}
      {data ? (
        <>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {[
              { label: 'Available balance', value: money(data.available) },
              { label: 'Pending', value: money(data.pending) },
              { label: 'Total earned', value: money(data.gross) },
              { label: 'Paid out', value: money(data.settled) },
            ].map((s) => (
              <Card key={s.label}>
                <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13 }}>{s.label}</p>
                <p style={{ margin: '8px 0 0', fontSize: 20, fontWeight: 700 }}>{s.value}</p>
              </Card>
            ))}
          </div>
          <div style={{ marginTop: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Activity</h3>
            {(data.ledger || []).length ? (
              <Table>
                <THead>
                  <Th>When</Th>
                  <Th>Type</Th>
                  <Th>Amount</Th>
                  <Th>Ref</Th>
                </THead>
                <TBody>
                  {data.ledger.slice(0, 40).map((r: any) => (
                    <Tr key={r.id}>
                      <Td>{new Date(r.createdAt).toLocaleString()}</Td>
                      <Td>{humanizeLedgerType(r)}</Td>
                      <Td>{String(r.amount)}</Td>
                      <Td>{r.refId || r.refType || '—'}</Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            ) : (
              <EmptyState icon="wallet" title="No activity yet" description="Completed orders will appear here." />
            )}
          </div>
        </>
      ) : null}
    </SellerShell>
  );
}
