'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

type ApiKeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt?: string | null;
  createdAt: string;
};

type WebhookRow = {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
};

type PlanInfo = {
  planCode: string;
  status: string;
  features: Record<string, boolean>;
};

export default function DeveloperPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [hooks, setHooks] = useState<WebhookRow[]>([]);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [keyName, setKeyName] = useState('Default');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [createdKey, setCreatedKey] = useState('');
  const [createdSecret, setCreatedSecret] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function load() {
    if (!session?.token) return;
    setLoading(true);
    setError('');
    try {
      const [k, w, p] = await Promise.all([
        api<ApiKeyRow[]>(workspacePath(workspaceId, '/developer/api-keys'), { token: session.token }),
        api<WebhookRow[]>(workspacePath(workspaceId, '/developer/webhooks'), { token: session.token }),
        api<PlanInfo>(workspacePath(workspaceId, '/billing/plan'), { token: session.token }),
      ]);
      setKeys(k || []);
      setHooks(w || []);
      setPlan(p);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, workspaceId]);

  async function createKey() {
    if (!session?.token) return;
    setBusy('key');
    setError('');
    setOk('');
    setCreatedKey('');
    try {
      const res = await api<{ apiKey: string }>(workspacePath(workspaceId, '/developer/api-keys'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ name: keyName || 'API key' }),
      });
      setCreatedKey(res.apiKey);
      setOk('API key created. Copy it now.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function revokeKey(id: string) {
    if (!session?.token || !confirm('Revoke this API key?')) return;
    setBusy(id);
    try {
      await api(workspacePath(workspaceId, `/developer/api-keys/${id}`), {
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

  async function createWebhook() {
    if (!session?.token || !webhookUrl.trim()) return;
    setBusy('hook');
    setError('');
    setOk('');
    setCreatedSecret('');
    try {
      const res = await api<{ secret: string }>(workspacePath(workspaceId, '/developer/webhooks'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ url: webhookUrl.trim() }),
      });
      setCreatedSecret(res.secret);
      setWebhookUrl('');
      setOk('Webhook endpoint added.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function removeWebhook(id: string) {
    if (!session?.token || !confirm('Remove this webhook?')) return;
    setBusy(id);
    try {
      await api(workspacePath(workspaceId, `/developer/webhooks/${id}`), {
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
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Setup"
        title="Developer"
        description="API keys and outbound webhooks for your store. Requires Starter plan or higher."
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {ok ? <Alert tone="success">{ok}</Alert> : null}
      {createdKey ? (
        <Alert tone="warning">
          API key (copy once): <code style={{ wordBreak: 'break-all' }}>{createdKey}</code>
        </Alert>
      ) : null}
      {createdSecret ? (
        <Alert tone="warning">
          Webhook secret: <code>{createdSecret}</code>
        </Alert>
      ) : null}

      {loading ? (
        <Skeleton height={120} />
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
          <Card>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>Plan</strong>
              <Badge>{plan?.planCode || 'free'}</Badge>
              <span style={{ color: 'var(--ns-muted)', fontSize: 13 }}>
                API {plan?.features?.advanced_api ? 'on' : 'off'} · Webhooks{' '}
                {plan?.features?.webhooks ? 'on' : 'off'}
              </span>
            </div>
            <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
              Public API base: <code>/api/v1</code> with header <code>Authorization: Bearer ns_…</code>
            </p>
          </Card>

          <Card>
            <h3 style={{ marginTop: 0 }}>API keys</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <Input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Key name" />
              <Button onClick={() => void createKey()} disabled={busy === 'key'}>
                Create key
              </Button>
            </div>
            {!keys.length ? (
              <EmptyState title="No API keys" description="Create a key to read products and orders." />
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
                {keys.map((k) => (
                  <li
                    key={k.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderTop: '1px solid var(--ns-border)',
                    }}
                  >
                    <div>
                      <strong>{k.name}</strong>{' '}
                      <code style={{ fontSize: 12 }}>{k.keyPrefix}…</code>
                      <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>
                        {(k.scopes || []).join(', ')}
                      </div>
                    </div>
                    <Button variant="ghost" onClick={() => void revokeKey(k.id)} disabled={busy === k.id}>
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h3 style={{ marginTop: 0 }}>Webhooks</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
              <Input
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://example.com/hooks/neostore"
                style={{ minWidth: 280, flex: 1 }}
              />
              <Button onClick={() => void createWebhook()} disabled={busy === 'hook'}>
                Add endpoint
              </Button>
            </div>
            {!hooks.length ? (
              <EmptyState title="No webhooks" description="Get order.created / order.paid events delivered to your URL." />
            ) : (
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
                {hooks.map((h) => (
                  <li
                    key={h.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 0',
                      borderTop: '1px solid var(--ns-border)',
                    }}
                  >
                    <div>
                      <code style={{ fontSize: 13 }}>{h.url}</code>
                      <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>
                        {(h.events || []).join(', ')} · {h.enabled ? 'enabled' : 'disabled'}
                      </div>
                    </div>
                    <Button variant="ghost" onClick={() => void removeWebhook(h.id)} disabled={busy === h.id}>
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </SellerShell>
  );
}
