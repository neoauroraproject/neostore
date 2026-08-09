'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@neostore/ui';
import { API } from '../../../lib/api';
import { loadSession } from '../../../lib/session';
import { api } from '../../../lib/api';

type TabId = 'installed' | 'available' | 'updates' | 'disabled' | 'official' | 'community';

const TABS: { id: TabId; label: string }[] = [
  { id: 'installed', label: 'Installed' },
  { id: 'available', label: 'Available' },
  { id: 'updates', label: 'Updates' },
  { id: 'disabled', label: 'Disabled' },
  { id: 'official', label: 'Official' },
  { id: 'community', label: 'Community' },
];

export default function PlatformExtensionsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState('');
  const [tab, setTab] = useState<TabId>('installed');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (t: string, tabId: TabId) => {
    setLoading(true);
    setError('');
    try {
      const d = await api(`/admin/extensions/manager?tab=${tabId}`, { token: t });
      setData(d);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) return;
    setToken(s.token);
    void load(s.token, tab);
  }, [load, tab]);

  async function toggle(id: string, enable: boolean) {
    if (!token) return;
    setBusy(id);
    setError('');
    setOk('');
    try {
      await api(`/admin/extensions/${encodeURIComponent(id)}/${enable ? 'enable' : 'disable'}`, {
        method: 'POST',
        token,
      });
      setOk(enable ? 'Plugin activated for the platform.' : 'Plugin disabled — data retained.');
      await load(token, tab);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function installRegistry(packageId: string) {
    if (!token) return;
    setBusy(packageId);
    setError('');
    setOk('');
    try {
      const res = await api<any>('/admin/extensions/install/registry', {
        method: 'POST',
        token,
        body: JSON.stringify({ packageId }),
      });
      setOk(`Installed ${packageId}. Permissions: ${(res.permissions || []).join(', ') || 'none'}`);
      setTab('installed');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function uninstall(id: string) {
    if (!token) return;
    if (!confirm(`Uninstall ${id}? Settings are kept unless you purge.`)) return;
    setBusy(id);
    try {
      await api(`/admin/extensions/${encodeURIComponent(id)}`, { method: 'DELETE', token });
      setOk('Uninstalled.');
      await load(token, tab);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function uploadZip(file: File) {
    if (!token) return;
    setUploading(true);
    setError('');
    setOk('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(`${API}/admin/extensions/install/zip`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.message === 'string'
            ? data.message
            : Array.isArray(data?.message)
              ? data.message.join(', ')
              : `Upload failed (${res.status})`;
        throw new Error(msg);
      }
      const name = data?.extension?.name || data?.extension?.extensionId || 'plugin';
      const warn = (data?.warnings || []).join(' ');
      setOk(`Installed “${name}”. ${warn}`.trim());
      setTab('installed');
      await load(token, 'installed');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const [dragging, setDragging] = useState(false);
  const items: any[] = data?.items || [];

  return (
    <>
      <PageHeader
        eyebrow="Marketplace"
        title="Add plugins"
        description={`Upload a ZIP or install from the catalog. Core ${data?.coreVersion || '…'}.`}
        actions={
          <Button size="sm" disabled={uploading || !token} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Uploading…' : 'Add plugin (ZIP)'}
          </Button>
        }
      />

      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void uploadZip(f);
        }}
        onClick={() => fileRef.current?.click()}
        style={{
          marginBottom: 16,
          padding: '28px 20px',
          borderRadius: 16,
          border: `2px dashed ${dragging ? 'var(--ns-accent)' : 'var(--ns-border)'}`,
          background: dragging ? 'var(--ns-accent-soft)' : 'var(--ns-surface-elevated)',
          cursor: uploading || !token ? 'not-allowed' : 'pointer',
          textAlign: 'center',
          opacity: !token ? 0.6 : 1,
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".zip,application/zip"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadZip(f);
          }}
        />
        <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>Drop a plugin ZIP here</div>
        <p style={{ margin: '0 auto', maxWidth: 480, fontSize: 13, color: 'var(--ns-muted)' }}>
          Or click to browse. Package must include <code>neostore.extension.json</code> (WordPress-style).
          Community code is registered as metadata only — not executed in the API.
        </p>
        <div style={{ marginTop: 14 }}>
          <Button
            size="sm"
            disabled={uploading || !token}
            onClick={(e) => {
              e.stopPropagation();
              fileRef.current?.click();
            }}
          >
            {uploading ? 'Uploading…' : 'Choose ZIP file'}
          </Button>
        </div>
        {!token ? (
          <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--ns-danger)' }}>
            Sign in as Super Admin to upload.
          </p>
        ) : null}
      </div>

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

      <Tabs value={tab} onValueChange={(id) => setTab(id as TabId)}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div style={{ marginTop: 16, display: 'grid', gap: 10 }}>
        {loading ? <Skeleton height={120} radius={16} /> : null}
        {!loading && !items.length ? (
          <EmptyState
            icon="layers"
            title="Nothing here"
            description={
              tab === 'available'
                ? 'Registry has no uninstalled packages — or upload a ZIP above.'
                : 'No plugins in this view.'
            }
          />
        ) : null}
        {items.map((e) => {
          const id = e.extensionId || e.id;
          const status = e.status || (e.runtimeEnabled ? 'enabled' : 'disabled');
          const isAvailableOnly = status === 'available' || tab === 'available';
          return (
            <Card key={id} padding={16}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{e.name}</strong>
                    <Badge>{e.type}</Badge>
                    {(e.official || e.channel === 'official') && <Badge tone="accent">Official</Badge>}
                    {e.channel === 'community' && <Badge>Community</Badge>}
                    <Badge tone={status === 'enabled' || e.runtimeEnabled ? 'success' : 'warning'}>
                      {String(status)}
                    </Badge>
                    {e.updateAvailable ? <Badge tone="warning">Update {e.latestVersion}</Badge> : null}
                    {e.integrityOk ? <Badge tone="success">Integrity OK</Badge> : null}
                  </div>
                  <p style={{ margin: '6px 0 0', color: 'var(--ns-muted)', fontSize: 13 }}>
                    v{e.version}
                    {e.description ? ` — ${e.description}` : ''}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!isAvailableOnly ? (
                    <Link href={`/platform/extensions/${encodeURIComponent(id)}`}>
                      <Button size="sm" variant="secondary">
                        Details
                      </Button>
                    </Link>
                  ) : null}
                  {isAvailableOnly ? (
                    <Button size="sm" disabled={busy === id} onClick={() => installRegistry(id)}>
                      {busy === id ? 'Installing…' : 'Install'}
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy === id}
                        onClick={() => toggle(id, !(e.runtimeEnabled ?? status === 'enabled'))}
                      >
                        {e.runtimeEnabled || status === 'enabled' ? 'Disable' : 'Activate'}
                      </Button>
                      {!e.official && (
                        <Button size="sm" variant="danger" disabled={busy === id} onClick={() => uninstall(id)}>
                          Uninstall
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
