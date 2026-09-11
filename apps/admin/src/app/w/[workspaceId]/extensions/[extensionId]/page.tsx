'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Alert, Badge, Button, Card, Input, PageHeader, Skeleton } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../../components/SellerShell';
import { api, workspacePath } from '../../../../../lib/api';

type SettingField = {
  key: string;
  type: string;
  label?: string;
  required?: boolean;
  description?: string;
  placeholder?: string;
};

export default function ExtensionSettingsPage() {
  const params = useParams<{ workspaceId: string; extensionId: string }>();
  const { workspaceId, extensionId } = params;
  const id = decodeURIComponent(extensionId);
  const session = useSellerSession(workspaceId);
  const [ext, setExt] = useState<any>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!session?.token) return;
    setLoading(true);
    try {
      const data = await api<any>(workspacePath(workspaceId, '/extensions'), { token: session.token });
      const found = (data.extensions || []).find((e: any) => e.id === id);
      setExt(found);
      const next: Record<string, string> = {};
      for (const f of (found?.contributes?.settings || []) as SettingField[]) {
        const v = found.settings?.[f.key];
        if (f.type === 'boolean') {
          const on =
            v === true ||
            v === 'true' ||
            (v == null && found.workspaceEnabled !== false);
          next[f.key] = on ? 'true' : 'false';
        } else {
          next[f.key] = v == null || v === '••••••••' ? '' : String(v);
        }
      }
      setForm(next);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, workspaceId, id]);

  async function toggleActive(enable: boolean) {
    if (!session?.token) return;
    setBusy(true);
    setError('');
    setOk('');
    try {
      await api(
        workspacePath(workspaceId, `/extensions/${encodeURIComponent(id)}/${enable ? 'enable' : 'disable'}`),
        { method: 'POST', token: session.token },
      );
      setForm((prev) => ({ ...prev, enabled: enable ? 'true' : 'false' }));
      setOk(enable ? 'Active at checkout.' : 'Turned off for this store.');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!session?.token) return;
    setError('');
    setOk('');
    setBusy(true);
    try {
      const body: Record<string, unknown> = { ...form };
      for (const f of (ext?.contributes?.settings || []) as SettingField[]) {
        if (f.type === 'boolean') body[f.key] = form[f.key] === 'true' || form[f.key] === '1';
        if (f.type === 'number' && form[f.key] !== '') body[f.key] = Number(form[f.key]);
        if (f.type === 'secret' && !form[f.key]) delete body[f.key];
      }
      await api(workspacePath(workspaceId, `/extensions/${encodeURIComponent(id)}/settings`), {
        method: 'PATCH',
        token: session.token,
        body: JSON.stringify(body),
      });
      setOk('Settings saved.');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const fields = ((ext?.contributes?.settings || []) as SettingField[]).filter((f) => f.key !== 'enabled');
  const isPayment = ext?.type === 'payment_gateway';
  const active = Boolean(ext?.workspaceEnabled);
  const platformManaged = Boolean(ext?.platformManaged);

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow={isPayment ? 'Payments' : 'Add-on'}
        title={ext?.name || 'Settings'}
        description={ext?.description || 'Configure this method for your store.'}
        actions={
          <Link href={`/w/${workspaceId}/extensions`}>
            <Button size="sm" variant="secondary">
              Back
            </Button>
          </Link>
        }
      />
      {loading ? <Skeleton height={180} radius={16} /> : null}
      {!loading && !ext ? (
        <Alert tone="danger" title="Not found">
          This add-on is not available.
        </Alert>
      ) : null}
      {!loading && ext ? (
        <div style={{ display: 'grid', gap: 16, maxWidth: 640 }}>
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15 }}>Status for this store</strong>
                  <Badge tone={active ? 'success' : 'warning'}>{active ? 'Active' : 'Off'}</Badge>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
                  {platformManaged
                    ? 'Keys are set by Super Admin. Activate to offer Neo Store Crypto at checkout.'
                    : isPayment
                      ? 'When active, buyers can choose this method at checkout (if details below are complete).'
                      : 'Turn this add-on on or off for your store.'}
                </p>
              </div>
              <Button size="sm" disabled={busy} onClick={() => toggleActive(!active)}>
                {active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          </Card>

          {platformManaged ? (
            <Card padding={24}>
              <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13 }}>
                This checkout method is configured on the platform. There are no API keys to enter here.
              </p>
            </Card>
          ) : (
          <Card padding={24}>
            <form onSubmit={save} style={{ display: 'grid', gap: 14 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                {isPayment ? 'Payee & checkout details' : 'Settings'}
              </div>
              {!fields.length ? (
                <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13 }}>
                  No extra fields for this add-on.
                </p>
              ) : null}
              {fields.map((f) => (
                <label key={f.key} style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
                  <span>
                    {f.label || f.key}
                    {f.required ? <span style={{ color: 'var(--ns-danger)' }}> *</span> : null}
                  </span>
                  {f.description ? (
                    <span style={{ fontWeight: 400, color: 'var(--ns-muted)', fontSize: 12 }}>
                      {f.description}
                    </span>
                  ) : null}
                  {f.type === 'boolean' ? (
                    <select
                      value={form[f.key] || 'false'}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      style={{
                        height: 44,
                        borderRadius: 12,
                        border: '1px solid var(--ns-border)',
                        padding: '0 12px',
                        background: 'var(--ns-surface)',
                      }}
                    >
                      <option value="true">Yes</option>
                      <option value="false">No</option>
                    </select>
                  ) : f.type === 'text' ? (
                    <textarea
                      value={form[f.key] || ''}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || ''}
                      rows={4}
                      style={{
                        borderRadius: 12,
                        border: '1px solid var(--ns-border)',
                        padding: 12,
                        font: 'inherit',
                        resize: 'vertical',
                        background: 'var(--ns-surface)',
                      }}
                    />
                  ) : (
                    <Input
                      type={f.type === 'secret' ? 'password' : f.type === 'number' ? 'number' : 'text'}
                      value={form[f.key] || ''}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      placeholder={f.placeholder || (f.type === 'secret' ? 'Leave blank to keep' : '')}
                    />
                  )}
                </label>
              ))}
              {ok ? <Alert tone="success" title="Saved">{ok}</Alert> : null}
              {error ? <Alert tone="danger" title="Error">{error}</Alert> : null}
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save settings'}
              </Button>
            </form>
          </Card>
          )}
        </div>
      ) : null}
    </SellerShell>
  );
}
