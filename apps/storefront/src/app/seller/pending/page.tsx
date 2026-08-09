'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, PageHeader, Skeleton } from '@neostore/ui';
import { API } from '../../../lib/browser-api';

export default function SellerPendingPage() {
  const [app, setApp] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('ns_admin_token');
      if (!raw) {
        setError('Sign in to view application status.');
        return;
      }
      const session = JSON.parse(raw);
      if (session.application) setApp(session.application);
      fetch(`${API}/auth/seller/application`, {
        headers: { Authorization: `Bearer ${session.token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.application) {
            setApp(d.application);
            localStorage.setItem(
              'ns_admin_token',
              JSON.stringify({ ...session, application: d.application }),
            );
            if (d.application.status === 'approved') window.location.href = '/admin';
            if (d.application.status === 'rejected') window.location.href = '/seller/rejected';
          }
        })
        .catch((e) => setError(e.message));
    } catch {
      setError('Invalid session');
    }
  }, []);

  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 560, paddingBottom: 64 }}>
      <PageHeader
        eyebrow="Seller"
        title="Application under review"
        description="A Super Admin must approve your store before the seller dashboard unlocks."
      />
      <Card padding={24}>
        {!app && !error ? <Skeleton height={80} radius={12} /> : null}
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {app ? (
          <>
            <Alert tone="info" title={app.storeName || 'Seller application'}>
              Status: <strong>{app.status}</strong>
              {app.createdAt ? ` · submitted ${new Date(app.createdAt).toLocaleString()}` : ''}
            </Alert>
            <p style={{ color: 'var(--ns-muted)', fontSize: 14 }}>
              You can browse as a customer while you wait. We will email you when a decision is made (if SMTP is configured).
            </p>
          </>
        ) : null}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <Link href="/portal">
            <Button size="sm" variant="secondary">
              Customer portal
            </Button>
          </Link>
          <Link href="/login?role=seller">
            <Button size="sm">Refresh status</Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
