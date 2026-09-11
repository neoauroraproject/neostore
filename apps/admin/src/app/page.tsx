'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, Input, PageHeader } from '@neostore/ui';
import { AdminChrome } from '../components/AdminChrome';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useI18n } from '../lib/i18n';
import {
  type ActiveContext,
  type AuthSession,
  clearSession,
  loadContext,
  loadSession,
  saveContext,
  saveSession,
  sessionFromAuthResponse,
} from '../lib/session';

const API = process.env.NEXT_PUBLIC_API_URL || '/api';

function redirectForContext(ctx: ActiveContext, session: AuthSession) {
  if (ctx.kind === 'seller') {
    window.location.href = `/admin/w/${ctx.workspaceId}`;
    return true;
  }
  if (ctx.kind === 'platform') {
    window.location.href = '/admin/platform';
    return true;
  }
  if (ctx.kind === 'customer') {
    window.location.href = '/portal';
    return true;
  }
  if (session.application?.status === 'pending') {
    window.location.href = '/seller/pending';
    return true;
  }
  if (session.application?.status === 'rejected') {
    window.location.href = '/seller/rejected';
    return true;
  }
  return false;
}

export default function AdminHome() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [context, setContext] = useState<ActiveContext>({ kind: 'customer' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const googleToken = params.get('google_token');
    if (googleToken) {
      void (async () => {
        try {
          const me = await fetch(`${API}/auth/me`, {
            headers: { Authorization: `Bearer ${googleToken}` },
          }).then((r) => r.json());
          const workspaces = (me.workspaces || []).map((w: any) => ({
            id: w.id,
            name: w.name,
            slug: w.slug || w.store?.slug,
          }));
          const s: AuthSession = {
            token: googleToken,
            role: me.user?.role || me.role,
            email: me.user?.email || me.email,
            name: me.user?.name || me.name,
            workspaces,
          };
          saveSession(s);
          const ctx = loadContext(s);
          saveContext(ctx);
          setSession(s);
          setContext(ctx);
          window.history.replaceState({}, '', '/admin');
          if (redirectForContext(ctx, s)) {
            setRedirecting(true);
          }
        } catch {
          setError('Google sign-in failed');
        }
      })();
      return;
    }
    const s = loadSession();
    if (s) {
      const ctx = loadContext(s);
      setSession(s);
      setContext(ctx);
      if (redirectForContext(ctx, s)) {
        setRedirecting(true);
      }
    }
  }, []);

  async function login() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: email, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Login failed');
        return;
      }
      const next = sessionFromAuthResponse(data);
      saveSession(next);
      const ctx = loadContext(next);
      saveContext(ctx);
      setSession(next);
      setContext(ctx);
      if (redirectForContext(ctx, next)) {
        setRedirecting(true);
        return;
      }
    } catch (e: any) {
      setError(e?.message || 'Network error');
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    clearSession();
    setSession(null);
    setRedirecting(false);
  }

  async function onContext(ctx: ActiveContext) {
    setContext(ctx);
    saveContext(ctx);
    if (session && redirectForContext(ctx, session)) {
      setRedirecting(true);
    }
  }

  if (!session) {
    return (
      <main className="ns-container" style={{ paddingTop: 72, maxWidth: 420 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <LanguageSwitcher compact />
        </div>
        <PageHeader
          eyebrow="Console"
          title={t('common.signin')}
          description="Use the Admin email or Admin name from install, plus the password you set."
        />
        <Card padding={24}>
          <div style={{ display: 'grid', gap: 12 }}>
            <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
              Email or admin name
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com or Admin"
                autoComplete="username"
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600 }}>
              Password
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Install password"
                autoComplete="current-password"
              />
            </label>
            <Button onClick={login} disabled={loading} fullWidth>
              {loading ? t('common.loading') : t('common.signin')}
            </Button>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ns-muted)' }}>
              Sellers apply from the storefront. <a href="/forgot-password">Forgot password?</a>
            </p>
            {error ? (
              <p style={{ color: 'var(--ns-danger)', margin: 0 }}>
                {error}
                {/invalid credentials/i.test(error)
                  ? ' — check ADMIN_EMAIL / ADMIN_NAME and password in /opt/neostore/.env'
                  : ''}
              </p>
            ) : null}
          </div>
        </Card>
      </main>
    );
  }

  if (redirecting) {
    return (
      <main className="ns-container" style={{ paddingTop: 72 }}>
        <p style={{ color: 'var(--ns-muted)' }}>Opening your workspace…</p>
      </main>
    );
  }

  const workspaceId = context.kind === 'seller' ? context.workspaceId : session.workspaces?.[0]?.id;

  return (
    <AdminChrome title="Console" session={session} context={context} onContext={onContext} onLogout={logout}>
      <PageHeader
        eyebrow="Console"
        title="Where to next?"
        description="Pick a destination. You will normally land here only when the usual redirect could not choose a workspace."
      />
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Link href="/platform">
          <Button>Go to platform</Button>
        </Link>
        {workspaceId ? (
          <Link href={`/w/${workspaceId}`}>
            <Button variant="secondary">Go to store</Button>
          </Link>
        ) : null}
      </div>
      {error ? <p style={{ color: 'var(--ns-danger)' }}>{error}</p> : null}
    </AdminChrome>
  );
}
