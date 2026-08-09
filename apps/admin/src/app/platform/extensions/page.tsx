'use client';

import { useCallback, useEffect, useState } from 'react';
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
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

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
  const [token, setToken] = useState('');
  const [tab, setTab] = useState<TabId>('installed');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (t: string, tabId: TabId) => {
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
    },
    [],
  );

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
      setOk(enable ? 'Extension activated.' : 'Extension disabled — data retained.');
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

  const items: any[] = data?.items || [];

  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Extension Manager"
        description={`Controlled packages only — Core ${data?.coreVersion || '…'}. No arbitrary git install.`}
      />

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
                ? 'Registry has no uninstalled packages.'
                : 'No extensions in this view.'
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
                    {id} · v{e.version}
                    {e.description ? ` — ${e.description}` : ''}
                  </p>
                  {(e.permissions || e.permissionsDisplay) && (
                    <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--ns-muted)' }}>
                      Permissions:{' '}
                      {(Array.isArray(e.permissions)
                        ? e.permissions
                        : Array.isArray(e.permissionsDisplay)
                          ? e.permissionsDisplay
                          : []
                      ).join(', ') || '—'}
                    </p>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
