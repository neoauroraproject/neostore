'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  StatusBadge,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

export default function PlatformSellersPage() {
  const [token, setToken] = useState('');
  const [tab, setTab] = useState<'applications' | 'sellers'>('applications');
  const [apps, setApps] = useState<any[]>([]);
  const [sellers, setSellers] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [commission, setCommission] = useState('');
  const [savingFee, setSavingFee] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load(t: string) {
    setLoading(true);
    setError('');
    try {
      const [a, s] = await Promise.all([
        api<any[]>('/admin/platform/applications', { token: t }),
        api<any[]>('/admin/platform/sellers', { token: t }),
      ]);
      setApps(Array.isArray(a) ? a : []);
      setSellers(Array.isArray(s) ? s : []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    setToken(s.token);
    void load(s.token);
  }, []);

  async function act(id: string, action: 'approve' | 'reject') {
    if (!token) return;
    setOk('');
    setError('');
    try {
      await api(`/admin/platform/applications/${id}/${action}`, {
        method: 'POST',
        token,
        body: JSON.stringify({ note }),
      });
      setOk(`Application ${action}d`);
      setNote('');
      await load(token);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function openSeller(workspaceId: string) {
    if (!token) return;
    setError('');
    try {
      const detail = await api<any>(`/admin/platform/sellers/${workspaceId}`, { token });
      setSelected(detail);
      const rate = Number(detail?.finance?.commissionRate);
      setCommission(Number.isFinite(rate) ? String(Math.round(rate * 10000) / 100) : '');
      setTab('sellers');
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function suspend(workspaceId: string, resume = false) {
    if (!token) return;
    try {
      await api(`/admin/platform/sellers/${workspaceId}/${resume ? 'reactivate' : 'suspend'}`, {
        method: 'POST',
        token,
        body: JSON.stringify({ note }),
      });
      setOk(resume ? 'Seller reactivated' : 'Seller suspended');
      await load(token);
      if (selected?.workspace?.id === workspaceId) await openSeller(workspaceId);
    } catch (e: any) {
      setError(e.message);
    }
  }

  const pending = apps.filter((a) => a.status === 'pending');

  return (
    <>
      <PageHeader
        eyebrow="Marketplace"
        title="Sellers"
        description="Review applications and operate seller workspaces across the platform."
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" variant={tab === 'applications' ? 'primary' : 'secondary'} onClick={() => setTab('applications')}>
              Applications ({pending.length})
            </Button>
            <Button size="sm" variant={tab === 'sellers' ? 'primary' : 'secondary'} onClick={() => setTab('sellers')}>
              Workspaces
            </Button>
          </div>
        }
      />
      {error ? <Alert tone="danger" style={{ marginBottom: 12 }}>{error}</Alert> : null}
      {ok ? <Alert tone="success" style={{ marginBottom: 12 }}>{ok}</Alert> : null}

      {tab === 'applications' ? (
        loading ? (
          <Card padding={24}>Loading…</Card>
        ) : !apps.length ? (
          <EmptyState icon="store" title="No applications" description="Seller registrations will appear here for review." />
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Review note (optional)" />
            {apps.map((a) => (
              <Card key={a.id} padding={18}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{a.storeName}</strong>
                      <StatusBadge status={a.status} />
                    </div>
                    <p style={{ margin: '8px 0 0', color: 'var(--ns-muted)', fontSize: 13 }}>
                      {a.user?.email || a.user?.name} · {a.description || 'No description'}
                    </p>
                    {a.reviewNote ? <p style={{ margin: '6px 0 0', fontSize: 13 }}>Note: {a.reviewNote}</p> : null}
                  </div>
                  {a.status === 'pending' ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button size="sm" onClick={() => act(a.id, 'approve')}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => act(a.id, 'reject')}>
                        Reject
                      </Button>
                    </div>
                  ) : a.workspaceId ? (
                    <Button size="sm" variant="secondary" onClick={() => openSeller(a.workspaceId)}>
                      Open workspace
                    </Button>
                  ) : null}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {tab === 'sellers' ? (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card padding={0}>
            <Table>
              <THead>
                <Th>Store</Th>
                <Th>Status</Th>
                <Th>Owners</Th>
                <Th>Counts</Th>
                <Th />
              </THead>
              <TBody>
                {sellers.map((s) => (
                  <Tr key={s.id}>
                    <Td>
                      <strong>{s.store?.title || s.name}</strong>
                      <div style={{ color: 'var(--ns-muted)', fontSize: 12 }}>{s.slug}</div>
                    </Td>
                    <Td>
                      <StatusBadge status={String(s.status || 'active')} />
                    </Td>
                    <Td style={{ fontSize: 13 }}>
                      {(s.owners || []).map((o: any) => o.email || o.name).join(', ') || '—'}
                    </Td>
                    <Td style={{ fontSize: 13 }}>
                      {s.counts?.products ?? 0} products · {s.counts?.orders ?? 0} orders
                    </Td>
                    <Td>
                      <Button size="sm" variant="secondary" onClick={() => openSeller(s.id)}>
                        View
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </Card>

          {selected ? (
            <Card padding={20}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>{selected.workspace?.store?.title || selected.workspace?.name}</strong>
                  <div style={{ color: 'var(--ns-muted)', fontSize: 13 }}>
                    {selected.workspace?.slug} · <Badge>{selected.workspace?.status}</Badge>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {selected.workspace?.status === 'suspended' ? (
                    <Button size="sm" onClick={() => suspend(selected.workspace.id, true)}>
                      Reactivate
                    </Button>
                  ) : (
                    <Button size="sm" variant="danger" onClick={() => suspend(selected.workspace.id)}>
                      Suspend
                    </Button>
                  )}
                  <Link href={`/w/${selected.workspace.id}`}>
                    <Button size="sm" variant="secondary">
                      Open as console
                    </Button>
                  </Link>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', marginTop: 16 }}>
                <Card padding={14}>
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>Gross</div>
                  <strong>{selected.finance?.gross ?? 0}</strong>
                </Card>
                <Card padding={14}>
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>Settleable</div>
                  <strong>{selected.finance?.settleable ?? 0}</strong>
                </Card>
                <Card padding={14}>
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>Orders</div>
                  <strong>{selected.finance?.orderCount ?? 0}</strong>
                </Card>
                <Card padding={14} style={{ gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 12, color: 'var(--ns-muted)', marginBottom: 8 }}>
                    Store fee override (%){selected.finance?.commissionOverride ? ' · active' : ''}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Input
                      value={commission}
                      onChange={(e) => setCommission(e.target.value)}
                      placeholder="Platform default"
                      style={{ maxWidth: 140 }}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={savingFee}
                      onClick={async () => {
                        if (!token) return;
                        setSavingFee(true);
                        setError('');
                        try {
                          await api(`/admin/platform/finance/workspaces/${selected.workspace.id}/commission-rate`, {
                            method: 'POST',
                            token,
                            body: JSON.stringify({ rate: Number(commission) / 100 }),
                          });
                          setOk('Store fee override saved.');
                          await openSeller(selected.workspace.id);
                        } catch (e: any) {
                          setError(e.message);
                        } finally {
                          setSavingFee(false);
                        }
                      }}
                    >
                      {savingFee ? 'Saving…' : 'Save override'}
                    </Button>
                  </div>
                </Card>
              </div>
              <div style={{ display: 'grid', gap: 16, gridTemplateColumns: '1fr 1fr', marginTop: 16 }} className="ns-seller-detail">
                <div>
                  <strong>Products</strong>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {(selected.products || []).slice(0, 12).map((p: any) => (
                      <li key={p.id}>
                        {p.name} · ${p.priceUsd}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <strong>Recent orders</strong>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {(selected.orders || []).slice(0, 12).map((o: any) => (
                      <li key={o.id}>
                        {o.trackingCode} · {o.amount} {o.currency} · {o.status}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <style>{`@media (max-width: 800px) { .ns-seller-detail { grid-template-columns: 1fr !important; } }`}</style>
            </Card>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
