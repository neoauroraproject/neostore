'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Skeleton } from '@neostore/ui';
import { api } from '../../../lib/api';
import { loadSession } from '../../../lib/session';

export default function PlatformTicketsPage() {
  const [token, setToken] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load(t: string) {
    setLoading(true);
    try {
      const data = await api<any[]>('/admin/platform/tickets', { token: t });
      setItems(Array.isArray(data) ? data : []);
      setError('');
    } catch (e: any) {
      setError(e.message);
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

  async function sendReply(id: string) {
    if (!token || !reply[id]?.trim()) return;
    await api(`/admin/platform/tickets/${id}/reply`, {
      method: 'POST',
      token,
      body: JSON.stringify({ body: reply[id] }),
    });
    setReply({ ...reply, [id]: '' });
    await load(token);
  }

  return (
    <>
      <PageHeader
        eyebrow="Communication"
        title="Tickets"
        description="Customer and seller support queue."
      />
      {loading ? <Skeleton height={100} radius={16} /> : null}
      {!loading && !items.length && !error ? (
        <EmptyState
          icon="inbox"
          title="No tickets yet"
          description="Support requests from customers and sellers will show up here."
        />
      ) : null}
      <div style={{ display: 'grid', gap: 12 }}>
        {!loading
          ? items.map((t) => (
              <Card key={t.id} padding={16}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <strong>{t.subject}</strong>
                  <Badge>{t.status}</Badge>
                  <Badge tone="accent">{t.kind}</Badge>
                </div>
                <div style={{ marginTop: 10, display: 'grid', gap: 6 }}>
                  {(t.messages || []).map((m: any) => (
                    <p key={m.id} style={{ margin: 0, fontSize: 13 }}>
                      <Badge>{m.authorKind}</Badge> {m.body}
                    </p>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <Input
                    value={reply[t.id] || ''}
                    onChange={(e) => setReply({ ...reply, [t.id]: e.target.value })}
                    placeholder="Reply…"
                  />
                  <Button size="sm" onClick={() => sendReply(t.id)}>
                    Send
                  </Button>
                </div>
              </Card>
            ))
          : null}
      </div>
      {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
    </>
  );
}
