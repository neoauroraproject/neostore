'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

function typeLabel(type: string) {
  if (type === 'payment_gateway') return 'Payment';
  if (type === 'theme') return 'Theme';
  return type.replace(/_/g, ' ');
}

export default function WorkspaceExtensionsPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [items, setItems] = useState<any[]>([]);
  const [platformCrypto, setPlatformCrypto] = useState<{ available?: boolean; offered?: boolean } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');

  async function load() {
    if (!session?.token) return;
    setLoading(true);
    try {
      const data = await api<any>(workspacePath(workspaceId, '/extensions'), { token: session.token });
      setItems(data.extensions || []);
      setPlatformCrypto(data.platformCrypto || null);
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

  async function toggle(id: string, enable: boolean) {
    if (!session?.token) return;
    setBusy(id);
    try {
      await api(
        workspacePath(workspaceId, `/extensions/${encodeURIComponent(id)}/${enable ? 'enable' : 'disable'}`),
        { method: 'POST', token: session.token },
      );
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  const visible = items.filter((e) => ['payment_gateway', 'theme'].includes(e.type));
  const payments = visible.filter((e) => e.type === 'payment_gateway');
  const others = visible.filter((e) => e.type !== 'payment_gateway');

  function renderCard(e: any) {
    const platformManaged = Boolean(e.platformManaged);
    const offerBlocked = platformManaged && !e.workspaceEnabled && platformCrypto?.available === false;
    return (
      <Card key={e.id} padding={16}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <strong>{e.name}</strong>
              <Badge>{typeLabel(e.type)}</Badge>
              <Badge tone={e.workspaceEnabled ? 'success' : 'warning'}>
                {e.workspaceEnabled ? 'Active' : 'Off'}
              </Badge>
              {platformManaged ? <Badge>Platform</Badge> : null}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
              {platformManaged
                ? offerBlocked
                  ? 'The platform has not enabled crypto checkout for this store yet.'
                  : 'Configured by the platform. Turn on to offer crypto checkout — you do not enter API keys.'
                : e.description}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {platformManaged ? null : (
              <Link href={`/w/${workspaceId}/extensions/${encodeURIComponent(e.id)}`}>
                <Button size="sm" variant="secondary">
                  Settings
                </Button>
              </Link>
            )}
            <Button
              size="sm"
              disabled={busy === e.id || offerBlocked}
              onClick={() => toggle(e.id, !e.workspaceEnabled)}
            >
              {e.workspaceEnabled ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Setup"
        title="Payments & add-ons"
        description="Choose checkout methods for this store. Open Settings to enter bank/card details or API keys."
      />
      {loading ? <Skeleton height={120} radius={16} /> : null}
      {!loading && !visible.length ? (
        <EmptyState icon="layers" title="Nothing installed" description="Ask the platform admin to install payment methods." />
      ) : null}
      {!loading && payments.length ? (
        <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>Payment methods</h2>
          {payments.map(renderCard)}
        </div>
      ) : null}
      {!loading && others.length ? (
        <div style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>Other add-ons</h2>
          {others.map(renderCard)}
        </div>
      ) : null}
      {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
    </SellerShell>
  );
}
