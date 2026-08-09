'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, Input, PageHeader } from '@neostore/ui';
import { API } from '../../lib/browser-api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`${API}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Request failed');
      setMsg('If that email exists, a reset link was sent (when SMTP is configured).');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 480, paddingBottom: 64 }}>
      <PageHeader eyebrow="Account" title="Forgot password" description="We'll email a reset link when SMTP is configured." />
      <Card padding={24}>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
          <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {msg ? <Alert tone="success">{msg}</Alert> : null}
          <Button type="submit" disabled={saving}>
            {saving ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
        <p style={{ marginTop: 16, fontSize: 13 }}>
          <Link href="/login">Back to login</Link>
        </p>
      </Card>
    </main>
  );
}
