'use client';

import type { FormEvent } from 'react';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Card, Input, PageHeader } from '@neostore/ui';
import { API } from '../../lib/browser-api';

function ResetForm() {
  const params = useSearchParams();
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const res = await fetch(`${API}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Reset failed');
      setMsg('Password updated. You can log in now.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding={24}>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
        <Input required value={token} onChange={(e) => setToken(e.target.value)} placeholder="Reset token" />
        <Input
          required
          type="password"
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="New password (min 8)"
        />
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {msg ? <Alert tone="success">{msg}</Alert> : null}
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Reset password'}
        </Button>
      </form>
      <p style={{ marginTop: 16, fontSize: 13 }}>
        <Link href="/login">Back to login</Link>
      </p>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 480, paddingBottom: 64 }}>
      <PageHeader eyebrow="Account" title="Reset password" description="Choose a new password for your NeoStore identity." />
      <Suspense fallback={<Card padding={24}>Loading…</Card>}>
        <ResetForm />
      </Suspense>
    </main>
  );
}
