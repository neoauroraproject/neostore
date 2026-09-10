'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Alert, Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';
import { useI18n } from '../../../../lib/i18n';

type DomainRow = {
  id: string;
  hostname: string;
  status: string;
  verificationToken: string;
  lastError?: string | null;
  dns?: {
    txtName: string;
    txtValue: string;
    cnameName: string;
    cnameTarget: string;
  };
};

export default function DomainsPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const { t } = useI18n();
  const [items, setItems] = useState<DomainRow[]>([]);
  const [hostname, setHostname] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function load() {
    if (!session?.token) return;
    setLoading(true);
    setError('');
    try {
      const rows = await api<DomainRow[]>(workspacePath(workspaceId, '/domains'), {
        token: session.token,
      });
      setItems(rows || []);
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

  async function add() {
    if (!session?.token || !hostname.trim()) return;
    setBusy('add');
    setError('');
    setOk('');
    try {
      const row = await api<DomainRow>(workspacePath(workspaceId, '/domains'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ hostname: hostname.trim() }),
      });
      setHostname('');
      setOk(`Added ${row.hostname}. Add the DNS records below, then Verify.`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function verify(id: string) {
    if (!session?.token) return;
    setBusy(id);
    setError('');
    setOk('');
    try {
      const row = await api<DomainRow>(workspacePath(workspaceId, `/domains/${id}/verify`), {
        method: 'POST',
        token: session.token,
        body: '{}',
      });
      setOk(row.status === 'active' ? 'Domain verified and active.' : 'Not verified yet — check DNS.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function remove(id: string) {
    if (!session?.token) return;
    if (!confirm('Remove this domain?')) return;
    setBusy(id);
    try {
      await api(workspacePath(workspaceId, `/domains/${id}`), {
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
        eyebrow="Store"
        title={t('domains.title')}
        description={t('domains.description')}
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

      <Card padding={20} style={{ marginBottom: 16, maxWidth: 640 }}>
        <div style={{ display: 'grid', gap: 10 }}>
          <strong>{t('domains.add')}</strong>
          <Input
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            placeholder="shop.example.com"
          />
          <Button size="sm" disabled={busy === 'add'} onClick={() => void add()}>
            {busy === 'add' ? t('common.loading') : t('domains.add')}
          </Button>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ns-muted)' }}>
            Point a CNAME to the platform edge host, or add a TXT record at{' '}
            <code>_neostore-challenge.your-domain</code> with the token shown after adding.
          </p>
        </div>
      </Card>

      {loading ? <Skeleton height={120} radius={16} /> : null}
      {!loading && !items.length ? (
        <EmptyState icon="external" title="No custom domains" description="Add a hostname to get DNS instructions." />
      ) : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {items.map((d) => (
          <Card key={d.id} padding={16}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{d.hostname}</strong>
                  <Badge tone={d.status === 'active' ? 'success' : 'warning'}>
                    {t(`domains.status.${d.status}` as any) || d.status}
                  </Badge>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--ns-muted)' }}>
                  TXT: <code>_neostore-challenge.{d.hostname}</code> = <code>{d.verificationToken}</code>
                </p>
                {d.lastError ? (
                  <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--ns-danger)' }}>{d.lastError}</p>
                ) : null}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button size="sm" variant="secondary" disabled={busy === d.id} onClick={() => void verify(d.id)}>
                  {t('domains.verify')}
                </Button>
                <Button size="sm" variant="danger" disabled={busy === d.id} onClick={() => void remove(d.id)}>
                  Remove
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </SellerShell>
  );
}
