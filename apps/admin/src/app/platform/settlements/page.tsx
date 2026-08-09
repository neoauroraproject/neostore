'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  Table,
  THead,
  Th,
  TBody,
  Tr,
  Td,
} from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

export default function PlatformSettlementsPage() {
  const [token, setToken] = useState('');
  const [sellers, setSellers] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [finance, setFinance] = useState<any>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    setToken(s.token);
    api<any[]>('/admin/platform/sellers', { token: s.token })
      .then((list) => {
        setSellers(list || []);
        if (list?.[0]?.id) setSelectedId(list[0].id);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!token || !selectedId) return;
    setFinance(null);
    api(`/admin/platform/finance/workspaces/${selectedId}`, { token })
      .then(setFinance)
      .catch((e) => setError(e.message));
  }, [token, selectedId]);

  async function settle() {
    if (!token || !selectedId) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      const res = await api<any>(`/admin/platform/finance/workspaces/${selectedId}/settle`, {
        method: 'POST',
        token,
        body: JSON.stringify({ amount: Number(amount), note: note || undefined }),
      });
      setOk(`Settled ${res.settlement?.amount} ${res.settlement?.currency}`);
      setAmount('');
      setFinance(res.finance);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Settlements"
        description="Pay out available seller balances. Each payout is recorded in the history below."
      />
      {loading ? <Skeleton height={180} radius={16} /> : null}
      {error ? (
        <Alert tone="danger" title="Error" style={{ marginBottom: 16 }}>
          {error}
        </Alert>
      ) : null}
      {ok ? (
        <Alert tone="success" title="Done" style={{ marginBottom: 16 }}>
          {ok}
        </Alert>
      ) : null}

      {!loading ? (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'minmax(220px, 280px) 1fr' }}>
          <Card padding={16}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Sellers</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {sellers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  style={{
                    textAlign: 'left',
                    padding: 10,
                    borderRadius: 10,
                    border: `1px solid ${selectedId === s.id ? 'var(--ns-accent)' : 'var(--ns-border)'}`,
                    background: selectedId === s.id ? 'var(--ns-surface-sunken)' : 'transparent',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{s.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>{s.slug}</div>
                </button>
              ))}
              {!sellers.length ? <EmptyState title="No sellers" description="Approve a seller application first." /> : null}
            </div>
          </Card>

          <div>
            {finance ? (
              <>
                <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', marginBottom: 16 }}>
                  {[
                    { label: 'Available balance', value: finance.available },
                    { label: 'Pending', value: finance.pending },
                    { label: 'Paid out', value: finance.settled },
                    { label: 'Total earned', value: finance.gross },
                  ].map((x) => (
                    <Card key={x.label} padding={14}>
                      <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>{x.label}</div>
                      <strong>{x.value}</strong>
                    </Card>
                  ))}
                </div>
                <Card padding={18} style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 700, marginBottom: 12 }}>Settle now</div>
                  <div style={{ display: 'grid', gap: 10, maxWidth: 360 }}>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                      Amount
                      <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
                    </label>
                    <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                      Note
                      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Wire ref / memo" />
                    </label>
                    <Button onClick={settle} disabled={busy || !amount}>
                      {busy ? 'Settling…' : 'Post settlement'}
                    </Button>
                  </div>
                </Card>
                {(finance.settlements || []).length ? (
                  <Table>
                    <THead>
                      <Th>Date</Th>
                      <Th>Amount</Th>
                      <Th>Note</Th>
                    </THead>
                    <TBody>
                      {finance.settlements.map((r: any) => (
                        <Tr key={r.id}>
                          <Td>{new Date(r.createdAt).toLocaleString()}</Td>
                          <Td>
                            {r.amount} {r.currency}
                          </Td>
                          <Td>{r.note || '—'}</Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                ) : (
                  <EmptyState title="No settlement history" description="Post the first settlement above." />
                )}
                <div style={{ marginTop: 12 }}>
                  <Link href={`/platform/sellers`}>
                    <Button variant="ghost" size="sm">
                      Back to sellers
                    </Button>
                  </Link>
                </div>
              </>
            ) : selectedId ? (
              <Skeleton height={200} radius={16} />
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
