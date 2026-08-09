'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Badge, Button, Card, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../../lib/api';
import { loadSession } from '../../../../lib/session';

export default function PlatformExtensionDetailPage() {
  const params = useParams<{ extensionId: string }>();
  const id = decodeURIComponent(params.extensionId);
  const [token, setToken] = useState('');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    setToken(s.token);
    setLoading(true);
    api(`/admin/extensions/${encodeURIComponent(id)}`, { token: s.token })
      .then(setData)
      .catch((e: any) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function toggle(enable: boolean) {
    if (!token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      await api(`/admin/extensions/${encodeURIComponent(id)}/${enable ? 'enable' : 'disable'}`, {
        method: 'POST',
        token,
      });
      setOk(enable ? 'Activated.' : 'Disabled.');
      const fresh = await api(`/admin/extensions/${encodeURIComponent(id)}`, { token });
      setData(fresh);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const installed = data?.installed;
  const runtime = data?.runtime;
  const manifest = (installed?.manifest || runtime || {}) as any;
  const name = installed?.name || runtime?.name || id;
  const enabled = runtime?.enabled ?? installed?.status === 'enabled';
  const settings: Array<{ key: string; label?: string; type?: string; description?: string }> =
    manifest?.contributes?.settings || runtime?.contributes?.settings || [];

  return (
    <>
      <PageHeader
        eyebrow="Plugins"
        title={name}
        description={manifest.description || runtime?.description || 'Plugin details and platform controls.'}
        actions={
          <Link href="/platform/extensions">
            <Button size="sm" variant="secondary">
              Back
            </Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={160} radius={16} /> : null}
      {error ? (
        <Alert tone="danger" title="Error" style={{ marginBottom: 12 }}>
          {error}
        </Alert>
      ) : null}
      {ok ? (
        <Alert tone="success" title="OK" style={{ marginBottom: 12 }}>
          {ok}
        </Alert>
      ) : null}
      {!loading ? (
        <div style={{ display: 'grid', gap: 16, maxWidth: 720 }}>
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Badge>{manifest.type || installed?.type || '—'}</Badge>
                  <Badge tone={enabled ? 'success' : 'warning'}>{enabled ? 'Enabled' : 'Disabled'}</Badge>
                  {installed?.channel ? <Badge>{installed.channel}</Badge> : null}
                  <Badge>v{installed?.version || manifest.version || '—'}</Badge>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
                  Platform-wide switch. Sellers still configure payee details under each store’s Payments &amp;
                  add-ons.
                </p>
              </div>
              <Button size="sm" disabled={busy} onClick={() => toggle(!enabled)}>
                {enabled ? 'Disable' : 'Activate'}
              </Button>
            </div>
          </Card>

          <Card padding={20}>
            <strong style={{ display: 'block', marginBottom: 10 }}>Declared settings (seller form)</strong>
            {!settings.length ? (
              <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13 }}>No settings schema.</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 13 }}>
                {settings.map((f) => (
                  <li key={f.key}>
                    <strong>{f.label || f.key}</strong>
                    {f.type ? ` · ${f.type}` : ''}
                    {f.description ? (
                      <div style={{ color: 'var(--ns-muted)', fontSize: 12 }}>{f.description}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card padding={20}>
            <strong style={{ display: 'block', marginBottom: 8 }}>Permissions</strong>
            <p style={{ margin: 0, fontSize: 13 }}>
              {(manifest.permissions || installed?.permissions || []).join(', ') || '—'}
            </p>
          </Card>
        </div>
      ) : null}
    </>
  );
}
