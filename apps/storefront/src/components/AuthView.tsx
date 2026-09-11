'use client';

import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Button, Card, Input, PageHeader, TextArea } from '@neostore/ui';
import { API } from '../lib/browser-api';
import { setCustomerSession } from '../lib/customer-session';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useI18n } from '@/lib/i18n';

function storeSlug() {
  return (process.env.NEXT_PUBLIC_STORE_SLUG || '').trim();
}

async function readJson(res: Response) {
  const text = await res.text();
  if (!text) {
    throw new Error(
      res.status === 502 || res.status === 503
        ? 'API is down (Bad Gateway). Run server update / check API container.'
        : `Empty response from API (HTTP ${res.status})`,
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`API returned non-JSON (HTTP ${res.status})`);
  }
}

function saveAdminSession(data: any) {
  const workspaces = (data.workspaces || (data.workspace ? [data.workspace] : [])).map((w: any) => ({
    id: w.id,
    name: w.name,
    slug: w.slug || w.store?.slug,
    membershipRole: w.membershipRole,
  }));
  localStorage.setItem(
    'ns_admin_token',
    JSON.stringify({
      token: data.accessToken || data.token,
      refreshToken: data.refreshToken,
      sessionId: data.sessionId,
      role: data.user?.role,
      email: data.user?.email,
      name: data.user?.name,
      emailVerified: data.user?.emailVerified,
      status: data.user?.status,
      workspaces,
      application: data.application || null,
    }),
  );
  return { workspaces, application: data.application };
}

export function AuthView({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useI18n();
  const initialRole = params.get('role') === 'seller' ? 'seller' : 'customer';
  const [role, setRole] = useState<'customer' | 'seller'>(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [saving, setSaving] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [resolvedSlug, setResolvedSlug] = useState(storeSlug());
  const slug = useMemo(() => resolvedSlug, [resolvedSlug]);

  useEffect(() => {
    fetch(`${API}/public`)
      .then(async (r) => {
        if (!r.ok) return null;
        return readJson(r).catch(() => null);
      })
      .then((d) => {
        if (!d) return;
        if (d?.store?.slug) setResolvedSlug(d.store.slug);
        setGoogleEnabled(Boolean(d?.store?.googleAuthEnabled));
      })
      .catch(() => null);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setInfo('');
    try {
      if (role === 'seller') {
        if (mode === 'register') {
          const res = await fetch(`${API}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password,
              name: name || email.split('@')[0],
              intent: 'seller',
              storeName: storeName || name || 'My Shop',
              description: description || undefined,
            }),
          });
          const data = await readJson(res);
          if (!res.ok) throw new Error(data?.message || 'Registration failed');
          saveAdminSession(data);
          router.push('/seller/pending');
          return;
        }

        const res = await fetch(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login: email, password }),
        });
        const data = await readJson(res);
        if (!res.ok) throw new Error(data?.message || 'Auth failed');
        const { workspaces, application } = saveAdminSession(data);
        if (data.user?.role === 'super_admin') {
          window.location.href = '/admin/platform';
          return;
        }
        if (workspaces[0]?.id) {
          window.location.href = `/admin/w/${workspaces[0].id}`;
          return;
        }
        if (application?.status === 'pending') {
          router.push('/seller/pending');
          return;
        }
        if (application?.status === 'rejected') {
          router.push('/seller/rejected');
          return;
        }
        router.push('/seller/apply');
        return;
      }

      let s = slug;
      if (!s) {
        const pub = await fetch(`${API}/public`);
        const cat = await readJson(pub);
        s = cat?.store?.slug;
      }
      if (!s) throw new Error('Store not available');
      await customerAuth(s);
    } catch (err: any) {
      setError(err.message || 'Failed');
    } finally {
      setSaving(false);
    }
  }

  async function customerAuth(s: string) {
    const path = mode === 'register' ? 'register' : 'login';
    const res = await fetch(`${API}/public/${encodeURIComponent(s)}/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: name || undefined }),
    });
    const data = await readJson(res);
    if (!res.ok) throw new Error(typeof data?.message === 'string' ? data.message : 'Auth failed');
    setCustomerSession(data.sessionToken);
    if (mode === 'register') setInfo('Account created. You can shop and manage orders in your portal.');
    router.push('/portal');
  }

  async function googleAuth() {
    setError('');
    try {
      const qs = new URLSearchParams({
        role,
        ...(role === 'customer' && slug ? { slug } : {}),
      });
      const res = await fetch(`${API}/oauth/google/start?${qs}`);
      const data = await readJson(res);
      if (!res.ok) throw new Error(data?.message || 'Google OAuth unavailable');
      window.location.href = data.url;
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <main className="ns-container" style={{ paddingTop: 48, paddingBottom: 64, maxWidth: 480 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <LanguageSwitcher compact />
      </div>
      <PageHeader
        eyebrow={t('auth.eyebrow')}
        title={mode === 'login' ? t('auth.login_title') : t('auth.register_title')}
        description={t('auth.description')}
      />
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {(['customer', 'seller'] as const).map((r) => (
          <Button key={r} size="sm" variant={role === r ? 'primary' : 'secondary'} onClick={() => setRole(r)}>
            {r === 'customer' ? t('auth.customer') : t('auth.seller')}
          </Button>
        ))}
      </div>
      <Card padding={24}>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
          {mode === 'register' ? (
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          ) : null}
          {mode === 'register' && role === 'seller' ? (
            <>
              <Input
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Store name"
              />
              <TextArea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell us what you sell (optional)"
              />
              <Alert tone="info" title="Application required">
                Seller access is granted after Super Admin review. You will not get a store until approved.
              </Alert>
            </>
          ) : null}
          <Input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
          />
          <Input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 8)"
            minLength={8}
          />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {info ? <Alert tone="success">{info}</Alert> : null}
          <Button type="submit" disabled={saving}>
            {saving
              ? 'Please wait…'
              : mode === 'login'
                ? 'Log in'
                : role === 'seller'
                  ? 'Submit seller application'
                  : 'Register'}
          </Button>
          {googleEnabled ? (
            <Button type="button" variant="secondary" onClick={googleAuth}>
              Continue with Google
            </Button>
          ) : null}
        </form>
        <div style={{ marginTop: 16, fontSize: 13, color: 'var(--ns-muted)', display: 'grid', gap: 8 }}>
          {mode === 'login' ? (
            <>
              <span>
                No account? <Link href={`/register?role=${role}`}>Register</Link>
              </span>
              <span>
                <Link href="/forgot-password">Forgot password?</Link>
              </span>
            </>
          ) : (
            <span>
              Have an account? <Link href={`/login?role=${role}`}>Log in</Link>
            </span>
          )}
        </div>
      </Card>
    </main>
  );
}
