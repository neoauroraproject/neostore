'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Button, Card, EmptyState, Input, PageHeader, Skeleton, Badge } from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../../components/SellerShell';
import { api, workspacePath } from '../../../../lib/api';

export default function SellerTicketsPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [items, setItems] = useState<any[]>([]);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  async function load() {
    if (!session?.token) return;
    setLoading(true);
    try {
      const data = await api<any[]>(workspacePath(workspaceId, '/tickets'), { token: session.token });
      const list = Array.isArray(data) ? data : [];
      setItems(list);
      if (selectedId && !list.some((t) => t.id === selectedId)) setSelectedId(list[0]?.id || null);
      else if (!selectedId && list[0]) setSelectedId(list[0].id);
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

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!session?.token) return;
    try {
      await api(workspacePath(workspaceId, '/tickets'), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ subject, body }),
      });
      setSubject('');
      setBody('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function sendReply() {
    if (!session?.token || !selectedId || !reply.trim()) return;
    try {
      await api(workspacePath(workspaceId, `/tickets/${selectedId}/reply`), {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ body: reply.trim() }),
      });
      setReply('');
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const selected = items.find((t) => t.id === selectedId);

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Support"
        title="Support with platform"
        description="Open a request to Super Admin when you need help. Replies appear in the thread below."
      />
      <Card padding={20} style={{ marginBottom: 16, maxWidth: 560 }}>
        <form onSubmit={create} style={{ display: 'grid', gap: 10 }}>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" required />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            rows={4}
            style={{ borderRadius: 12, border: '1px solid var(--ns-border)', padding: 12 }}
            placeholder="Describe the issue"
          />
          <Button type="submit">Message Super Admin</Button>
        </form>
      </Card>
      {loading ? <Skeleton height={100} radius={16} /> : null}
      {!loading && !items.length ? (
        <EmptyState title="No messages yet" description="When you message Super Admin, the conversation shows here." />
      ) : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {items.map((t) => (
          <Card
            key={t.id}
            padding={16}
            style={{
              cursor: 'pointer',
              outline: t.id === selectedId ? '1px solid var(--ns-accent)' : undefined,
            }}
            onClick={() => setSelectedId(t.id)}
          >
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <strong>{t.subject}</strong>
              <Badge>{t.status}</Badge>
            </div>
            {t.id === selectedId ? (
              <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                {(t.messages || []).map((m: any) => (
                  <p key={m.id} style={{ margin: 0, fontSize: 13 }}>
                    <Badge>{m.authorKind === 'super_admin' ? 'Platform' : 'You'}</Badge> {m.body}
                  </p>
                ))}
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Continue the conversation…"
                    onClick={(e) => e.stopPropagation()}
                  />
                  <Button
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      void sendReply();
                    }}
                  >
                    Reply
                  </Button>
                </div>
              </div>
            ) : (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
                {(t.messages || []).length} message(s) · click to open thread
              </p>
            )}
          </Card>
        ))}
      </div>
      {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
    </SellerShell>
  );
}
