'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Input, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

type Rule = {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  matchType?: string | null;
  matchCategoryContains?: string | null;
  matchNameContains?: string | null;
  action: 'allow' | 'review' | 'block';
  reason?: string | null;
};

export default function ProductPolicyPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [name, setName] = useState('');
  const [matchNameContains, setMatchNameContains] = useState('');
  const [action, setAction] = useState<'review' | 'block'>('block');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function load() {
    const session = loadSession();
    if (!session?.token) return;
    setLoading(true);
    try {
      const rows = await api<Rule[]>('/admin/platform/product-policy', { token: session.token });
      setRules(rows || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function create() {
    const session = loadSession();
    if (!session?.token || !name.trim()) return;
    setBusy('create');
    setError('');
    setOk('');
    try {
      await api('/admin/platform/product-policy', {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({
          name: name.trim(),
          matchNameContains: matchNameContains.trim() || undefined,
          action,
          reason: reason.trim() || undefined,
          priority: 50,
        }),
      });
      setName('');
      setMatchNameContains('');
      setReason('');
      setOk('Rule added.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function remove(id: string) {
    const session = loadSession();
    if (!session?.token || !confirm('Delete this rule?')) return;
    setBusy(id);
    try {
      await api(`/admin/platform/product-policy/${id}`, {
        method: 'DELETE',
        token: session.token,
      });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <PageHeader
        eyebrow="System"
        title="Product policy"
        description="Block or queue products for review before they go live. Rules run when sellers create or update listings."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {ok ? <Alert tone="success">{ok}</Alert> : null}

      <Card>
        <h3 style={{ marginTop: 0 }}>Add rule</h3>
        <div style={{ display: 'grid', gap: 8 }}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Rule name" />
          <Input
            value={matchNameContains}
            onChange={(e) => setMatchNameContains(e.target.value)}
            placeholder="Name contains (e.g. weapon)"
          />
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Buyer-facing reason" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as 'review' | 'block')}
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--ns-border)' }}
            >
              <option value="block">Block</option>
              <option value="review">Send to review</option>
            </select>
            <Button onClick={() => void create()} disabled={busy === 'create'}>
              Add rule
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <Skeleton height={100} />
      ) : (
        <Card>
          <h3 style={{ marginTop: 0 }}>Rules</h3>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {rules.map((r) => (
              <li
                key={r.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 0',
                  borderTop: '1px solid var(--ns-border)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong>{r.name}</strong> <Badge>{r.action}</Badge>
                  {!r.enabled ? <Badge>off</Badge> : null}
                  <div style={{ fontSize: 13, color: 'var(--ns-muted)' }}>
                    {[r.matchNameContains && `name∋${r.matchNameContains}`, r.matchType && `type=${r.matchType}`]
                      .filter(Boolean)
                      .join(' · ') || 'matches all'}
                    {r.reason ? ` — ${r.reason}` : ''}
                  </div>
                </div>
                <Button variant="ghost" onClick={() => void remove(r.id)} disabled={busy === r.id}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
