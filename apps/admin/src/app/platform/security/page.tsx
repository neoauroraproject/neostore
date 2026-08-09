'use client';

import { useEffect, useState } from 'react';
import { EmptyState, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

type AuditItem = {
  id: string;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  createdAt: string;
  meta?: unknown;
};

export default function SecurityPage() {
  const [items, setItems] = useState<AuditItem[] | null>(null);
  const [error, setError] = useState('');
  const [backup, setBackup] = useState<any>(null);

  useEffect(() => {
    const session = loadSession();
    if (!session?.token) return;
    void (async () => {
      try {
        const [audit, bak] = await Promise.all([
          api<{ items: AuditItem[] }>('/admin/platform/security/audit-logs?limit=80', {
            token: session.token,
          }),
          api('/admin/platform/backups/status', { token: session.token }).catch(() => null),
        ]);
        setItems(audit.items || []);
        setBackup(bak);
      } catch (e: any) {
        setError(e?.message || 'Failed to load audit log');
        setItems([]);
      }
    })();
  }, []);

  return (
    <div className="ns-container" style={{ paddingTop: 28, maxWidth: 960 }}>
      <PageHeader
        eyebrow="Platform"
        title="Security & audit"
        description="Privileged actions are recorded here. Secrets are never shown."
      />

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>Backups</h2>
        {backup?.ok ? (
          <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 14 }}>
            Last backup: {backup.at || '—'} · Size: {backup.size || '—'} · Path: {backup.path || '—'}
          </p>
        ) : (
          <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 14 }}>
            {backup?.message ||
              'No backup recorded on this host. Operators should run install/backup.sh and verify restore on staging.'}
          </p>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>Recent audit events</h2>
        {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
        {items === null ? <Skeleton height={120} /> : null}
        {items && !items.length ? (
          <EmptyState title="No audit events yet" description="Privileged actions will appear here." />
        ) : null}
        {items && items.length > 0 ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {items.map((a) => (
              <div
                key={a.id}
                style={{
                  display: 'grid',
                  gap: 4,
                  padding: '12px 0',
                  borderBottom: '1px solid var(--ns-border)',
                }}
              >
                <strong style={{ fontSize: 14 }}>{a.action}</strong>
                <span style={{ fontSize: 13, color: 'var(--ns-muted)' }}>
                  {a.entityType}
                  {a.entityId ? ` · ${a.entityId}` : ''}
                  {a.actorUserId ? ` · actor ${a.actorUserId.slice(0, 8)}…` : ''}
                  {' · '}
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );
}
