'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Button, Card, EmptyState, PageHeader, Skeleton, Table, THead, Th, TBody, Tr, Td } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

export default function SettlementsPage() {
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

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Money"
        title="Settlement history"
        description="Payouts the platform has already settled for this store."
        actions={
          <Link href={`/w/${workspaceId}/wallet`}>
            <Button variant="secondary" size="sm">
              Back to wallet
            </Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={160} radius={16} /> : null}
      {error ? <EmptyState icon="alert" title="Could not load settlements" description={error} /> : null}
      {data ? (
        <>
          <Alert tone="info" title="Manual settlement" style={{ marginBottom: 16 }}>
            Available {data.available} {data.currency}. Platform settles sellers manually — no automatic payouts in this phase.
          </Alert>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', marginBottom: 20 }}>
            {[
              { label: 'Available', value: data.available },
              { label: 'Settled', value: data.settled },
              { label: 'Pending', value: data.pending },
            ].map((s) => (
              <Card key={s.label} padding={18}>
                <div style={{ fontSize: 12, color: 'var(--ns-muted)', fontWeight: 600 }}>{s.label}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{s.value}</div>
              </Card>
            ))}
          </div>
          {(data.settlements || []).length ? (
            <Table>
              <THead>
                <Th>Date</Th>
                <Th>Amount</Th>
                <Th>Currency</Th>
                <Th>Note</Th>
              </THead>
              <TBody>
                {data.settlements.map((r: any) => (
                  <Tr key={r.id}>
                    <Td>{new Date(r.createdAt).toLocaleString()}</Td>
                    <Td>{r.amount}</Td>
                    <Td>{r.currency}</Td>
                    <Td>{r.note || '—'}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ) : (
            <EmptyState title="No settlements yet" description="When Super Admin settles funds, history appears here." />
          )}
        </>
      ) : null}
    </SellerShell>
  );
}
