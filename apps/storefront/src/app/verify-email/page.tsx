'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Alert, Button, Card, PageHeader } from '@neostore/ui';
import { API } from '../../lib/browser-api';

function VerifyInner() {
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [message, setMessage] = useState('Verifying…');

  useEffect(() => {
    if (!token) {
      setStatus('err');
      setMessage('Missing verification token.');
      return;
    }
    fetch(`${API}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.message || 'Verification failed');
        setStatus('ok');
        setMessage('Email verified. You can continue.');
      })
      .catch((e) => {
        setStatus('err');
        setMessage(e.message);
      });
  }, [token]);

  return (
    <Card padding={24}>
      <Alert tone={status === 'ok' ? 'success' : status === 'err' ? 'danger' : 'info'}>{message}</Alert>
      <div style={{ marginTop: 16 }}>
        <Link href="/login">
          <Button size="sm">Go to login</Button>
        </Link>
      </div>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 480, paddingBottom: 64 }}>
      <PageHeader eyebrow="Account" title="Verify email" description="Confirm your email address for NeoStore." />
      <Suspense fallback={<Card padding={24}>Loading…</Card>}>
        <VerifyInner />
      </Suspense>
    </main>
  );
}
