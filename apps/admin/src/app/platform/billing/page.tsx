'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Input, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

type Plan = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  priceMonthly: number;
  features: Record<string, boolean>;
};

type Sub = {
  id: string;
  status: string;
  workspace: { id: string; name: string; slug: string };
  plan: { code: string; name: string };
};

export default function PlatformBillingPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [planCode, setPlanCode] = useState('starter');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    const session = loadSession();
    if (!session?.token) return;
    setLoading(true);
    setError('');
    try {
      const [p, s] = await Promise.all([
        api<Plan[]>('/admin/platform/billing/plans', { token: session.token }),
        api<Sub[]>('/admin/platform/billing/subscriptions', { token: session.token }),
      ]);
      setPlans(p || []);
      setSubs(s || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function assign() {
    const session = loadSession();
    if (!session?.token || !workspaceId.trim()) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      await api(`/admin/platform/billing/workspaces/${workspaceId.trim()}/assign`, {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ planCode, status: 'active' }),
      });
      setOk(`Assigned ${planCode} to workspace.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <PageHeader
        eyebrow="System"
        title="Plans"
        description="Assign store plans. Entitlements drive domains, API, webhooks, white-label, and Mode A features."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {ok ? <Alert tone="success">{ok}</Alert> : null}
      {loading ? (
        <Skeleton height={120} />
      ) : (
        <>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {plans.map((p) => (
              <Card key={p.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{p.name}</strong>
                  <Badge>{p.code}</Badge>
                </div>
                <p style={{ fontSize: 13, color: 'var(--ns-muted)' }}>{p.description}</p>
                <p style={{ margin: 0, fontWeight: 600 }}>${p.priceMonthly}/mo</p>
              </Card>
            ))}
          </div>

          <Card>
            <h3 style={{ marginTop: 0 }}>Assign plan</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Input
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                placeholder="Workspace ID"
                style={{ minWidth: 260 }}
              />
              <select
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--ns-border)' }}
              >
                {plans.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Button onClick={() => void assign()} disabled={busy}>
                Assign
              </Button>
            </div>
          </Card>

          <Card>
            <h3 style={{ marginTop: 0 }}>Subscriptions</h3>
            {!subs.length ? (
              <p style={{ color: 'var(--ns-muted)' }}>No assigned subscriptions yet (stores use Free defaults).</p>
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                {subs.map((s) => (
                  <li
                    key={s.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderTop: '1px solid var(--ns-border)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>
                      {s.workspace.name} <code style={{ fontSize: 12 }}>{s.workspace.id}</code>
                    </span>
                    <span>
                      <Badge>{s.plan.code}</Badge> · {s.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
