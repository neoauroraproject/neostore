'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, PageHeader } from '@neostore/ui';
import { API } from '../../../lib/browser-api';

export default function SellerRejectedPage() {
  const [note, setNote] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem('ns_admin_token');
      if (!raw) return;
      const session = JSON.parse(raw);
      if (session.application?.reviewNote) setNote(session.application.reviewNote);
      fetch(`${API}/auth/seller/application`, {
        headers: { Authorization: `Bearer ${session.token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.application?.reviewNote) setNote(d.application.reviewNote);
        })
        .catch(() => null);
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 560, paddingBottom: 64 }}>
      <PageHeader
        eyebrow="Seller"
        title="Application rejected"
        description="Your seller request was not approved. You can update details and apply again."
      />
      <Card padding={24}>
        <Alert tone="warning" title="Not approved">
          {note || 'No review note was provided.'}
        </Alert>
        <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <Link href="/seller/apply">
            <Button size="sm">Apply again</Button>
          </Link>
          <Link href="/portal">
            <Button size="sm" variant="secondary">
              Customer portal
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
