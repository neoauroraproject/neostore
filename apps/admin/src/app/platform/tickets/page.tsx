'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

type TicketMsg = {
  id: string;
  authorKind: string;
  body: string;
  createdAt?: string;
};

type PlatformTicket = {
  id: string;
  subject: string;
  status: string;
  kind: string;
  workspaceId?: string | null;
  requesterLabel?: string;
  workspace?: { id: string; name: string; slug: string } | null;
  customer?: { name?: string | null; email?: string | null } | null;
  messages?: TicketMsg[];
  updatedAt?: string;
};

function authorLabel(kind: string) {
  if (kind === 'super_admin') return 'You';
  if (kind === 'seller') return 'Seller';
  if (kind === 'customer') return 'Customer';
  return kind;
}

export default function PlatformTicketsPage() {
  const [token, setToken] = useState('');
  const [items, setItems] = useState<PlatformTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  async function load(t: string, keepId?: string | null) {
    setLoading(true);
    try {
      const data = await api<PlatformTicket[]>('/admin/platform/tickets', { token: t });
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      setError('');
      const prefer = keepId && list.some((x) => x.id === keepId) ? keepId : list[0]?.id || null;
      setSelectedId(prefer);
    } catch (e: any) {
      setError(e.message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) {
      setLoading(false);
      return;
    }
    setToken(s.token);
    void load(s.token);
  }, []);

  const selected = useMemo(
    () => items.find((t) => t.id === selectedId) || null,
    [items, selectedId],
  );

  async function reply() {
    if (!token || !selected || !replyText.trim()) return;
    setSending(true);
    try {
      await api(`/admin/platform/tickets/${selected.id}/reply`, {
        method: 'POST',
        token,
        body: JSON.stringify({ body: replyText.trim() }),
      });
      setReplyText('');
      await load(token, selected.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Support"
        title="Support queue"
        description="Review tickets opened by customers and sellers, then reply in the thread. Super Admin does not create tickets here."
      />
      {loading ? <Skeleton height={180} radius={16} /> : null}
      {!loading && !items.length && !error ? (
        <EmptyState
          icon="inbox"
          title="No open support requests"
          description="When a customer or seller opens a ticket, it appears here for you to answer."
        />
      ) : null}

      {!loading && items.length ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(240px, 320px) minmax(0, 1fr)',
            gap: 16,
            alignItems: 'start',
          }}
          className="ns-ticket-inbox"
        >
          <div style={{ display: 'grid', gap: 8 }}>
            {items.map((t) => {
              const active = t.id === selectedId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setReplyText('');
                  }}
                  style={{
                    textAlign: 'left',
                    borderRadius: 12,
                    border: active ? '1px solid var(--ns-accent)' : '1px solid var(--ns-border)',
                    background: active ? 'var(--ns-surface-2, var(--ns-bg))' : 'var(--ns-surface, transparent)',
                    padding: 12,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                    <Badge>{t.status}</Badge>
                    <Badge tone="accent">{t.kind === 'seller' ? 'Seller' : t.kind === 'customer' ? 'Customer' : t.kind}</Badge>
                  </div>
                  <strong style={{ fontSize: 14, display: 'block' }}>{t.subject}</strong>
                  <span style={{ fontSize: 12, color: 'var(--ns-muted)' }}>
                    {t.requesterLabel || '—'}
                    {t.workspace?.name ? ` · ${t.workspace.name}` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          <Card padding={20}>
            {selected ? (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>{selected.subject}</h2>
                  <Badge>{selected.status}</Badge>
                </div>
                <p style={{ margin: '8px 0 16px', fontSize: 13, color: 'var(--ns-muted)' }}>
                  From {selected.requesterLabel || 'requester'}
                  {selected.workspace?.name ? ` · Store: ${selected.workspace.name}` : ''}
                </p>

                <div
                  style={{
                    display: 'grid',
                    gap: 10,
                    maxHeight: 420,
                    overflow: 'auto',
                    paddingBottom: 12,
                    marginBottom: 12,
                    borderBottom: '1px solid var(--ns-border)',
                  }}
                >
                  {(selected.messages || []).length ? (
                    (selected.messages || []).map((m) => (
                      <div
                        key={m.id}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          background:
                            m.authorKind === 'super_admin'
                              ? 'color-mix(in srgb, var(--ns-accent) 12%, transparent)'
                              : 'var(--ns-surface-2, rgba(0,0,0,0.03))',
                        }}
                      >
                        <div style={{ fontSize: 12, color: 'var(--ns-muted)', marginBottom: 4 }}>
                          {authorLabel(m.authorKind)}
                          {m.createdAt ? ` · ${new Date(m.createdAt).toLocaleString()}` : ''}
                        </div>
                        <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{m.body}</div>
                      </div>
                    ))
                  ) : (
                    <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13 }}>No messages yet.</p>
                  )}
                </div>

                <label style={{ display: 'grid', gap: 8, fontSize: 13, fontWeight: 600 }}>
                  Reply to this ticket
                  <Input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write your answer…"
                    aria-label="Reply message"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void reply();
                      }
                    }}
                  />
                </label>
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <Button onClick={() => void reply()} disabled={sending || !replyText.trim()}>
                    {sending ? 'Sending…' : 'Reply'}
                  </Button>
                </div>
              </>
            ) : (
              <EmptyState title="Select a ticket" description="Choose a request from the left to read and reply." />
            )}
          </Card>
        </div>
      ) : null}

      <style>{`
        @media (max-width: 800px) {
          .ns-ticket-inbox { grid-template-columns: 1fr !important; }
        }
      `}</style>

      {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
    </>
  );
}
