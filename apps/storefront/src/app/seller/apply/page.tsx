'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Input, PageHeader, TextArea } from '@neostore/ui';
import { API } from '../../../lib/browser-api';

export default function SellerApplyPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState('');
  const [storeSlug, setStoreSlug] = useState('');
  const [description, setDescription] = useState('');
  const [country, setCountry] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const raw = localStorage.getItem('ns_admin_token');
      if (!raw) {
        router.push('/login?role=seller');
        return;
      }
      const session = JSON.parse(raw);
      const res = await fetch(`${API}/auth/seller/apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ storeName, storeSlug, description, country, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Application failed');
      localStorage.setItem(
        'ns_admin_token',
        JSON.stringify({ ...session, application: data }),
      );
      router.push('/seller/pending');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="ns-container" style={{ paddingTop: 48, maxWidth: 560, paddingBottom: 64 }}>
      <PageHeader
        eyebrow="Seller"
        title="Seller application"
        description="Describe your store. Privileges are granted only after Super Admin approval."
      />
      <Card padding={24}>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
          <Input required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Store name" />
          <Input value={storeSlug} onChange={(e) => setStoreSlug(e.target.value)} placeholder="Preferred slug (optional)" />
          <TextArea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What will you sell?" />
          <Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country (optional)" />
          <Input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website (optional)" />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <Button type="submit" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit for review'}
          </Button>
        </form>
        <p style={{ marginTop: 16, fontSize: 13 }}>
          Need an account first? <Link href="/register?role=seller">Register as seller</Link>
        </p>
      </Card>
    </main>
  );
}
