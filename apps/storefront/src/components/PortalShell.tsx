'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { Button, Card, Icon, Input, PageHeader, type IconName } from '@neostore/ui';
import { getApiBase } from '@/lib/catalog';
import {
  clearCustomerSession,
  getCustomerSession,
  setCustomerSession,
} from '@/lib/customer-session';
import { useI18n } from '@/lib/i18n';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

type PluginMenu = { label: string; href: string; order?: number };

const PortalCtx = createContext<{ token: string }>({ token: '' });
export function usePortalToken() {
  return useContext(PortalCtx).token;
}

const PRIMARY: { href: string; labelKey: string; icon: IconName }[] = [
  { href: '/portal', labelKey: 'portal.dashboard', icon: 'home' },
  { href: '/portal/transactions', labelKey: 'portal.orders', icon: 'orders' },
  { href: '/portal/financial', labelKey: 'portal.wallet', icon: 'wallet' },
  { href: '/portal/profile', labelKey: 'portal.account', icon: 'user' },
];

const ACCOUNT_LINKS: { href: string; labelKey: string }[] = [
  { href: '/portal/profile', labelKey: 'portal.profile' },
  { href: '/portal/security', labelKey: 'portal.security' },
  { href: '/portal/support', labelKey: 'portal.support' },
  { href: '/portal/disputes', labelKey: 'portal.disputes' },
];

export function PortalShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/portal';
  const search = useSearchParams();
  const router = useRouter();
  const { t } = useI18n();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [customerToken, setCustomerToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [pluginMenus, setPluginMenus] = useState<PluginMenu[]>([]);

  useEffect(() => {
    const fromQuery = search.get('session');
    if (fromQuery) {
      setCustomerSession(fromQuery);
      router.replace(pathname || '/portal');
    }
    setToken(getCustomerSession());
    setLoading(false);
  }, [search, router, pathname]);

  useEffect(() => {
    if (!token) return;
    portalFetch('/customer/menus', token)
      .then((d: { menus?: PluginMenu[] }) => setPluginMenus(d.menus || []))
      .catch(() => setPluginMenus([]));
  }, [token]);

  function logout() {
    clearCustomerSession();
    setToken('');
    router.push('/login');
  }

  async function loginWithToken() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${getApiBase()}/customer/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: customerToken.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Login failed');
      setCustomerSession(data.sessionToken);
      setToken(data.sessionToken);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="ns-container" style={{ paddingTop: 48 }}>
        <p style={{ color: 'var(--ns-muted)' }}>{t('common.loading')}</p>
      </main>
    );
  }

  if (!token) {
    return (
      <main className="ns-container" style={{ paddingTop: 48, maxWidth: 480, paddingBottom: 48 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
          <LanguageSwitcher compact />
        </div>
        <PageHeader
          eyebrow={t('portal.eyebrow')}
          title={t('portal.title')}
          description={t('portal.login_hint')}
        />
        <Card padding={24} style={{ display: 'grid', gap: 12 }}>
          <Link href="/login">
            <Button>{t('portal.login_email')}</Button>
          </Link>
          <details style={{ marginTop: 8 }}>
            <summary
              style={{
                cursor: 'pointer',
                fontSize: 13,
                color: 'var(--ns-muted)',
                fontWeight: 600,
                listStyle: 'none',
              }}
            >
              {t('portal.other_sign_in')}
            </summary>
            <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
              <Input
                value={customerToken}
                onChange={(e) => setCustomerToken(e.target.value)}
                placeholder={t('portal.token_placeholder')}
              />
              <Button variant="secondary" disabled={busy} onClick={loginWithToken}>
                {t('portal.continue_token')}
              </Button>
            </div>
          </details>
          {error ? <p style={{ color: 'var(--ns-danger)', margin: 0 }}>{error}</p> : null}
        </Card>
      </main>
    );
  }

  const showAccountExtras =
    pathname.startsWith('/portal/profile') ||
    pathname.startsWith('/portal/security') ||
    pathname.startsWith('/portal/support') ||
    pathname.startsWith('/portal/disputes');

  const showPluginRow = pluginMenus.length > 0;

  return (
    <PortalCtx.Provider value={{ token }}>
      <main
        className="ns-container ns-reveal"
        style={{ paddingTop: 20, paddingBottom: 'calc(88px + env(safe-area-inset-bottom))' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 18,
            alignItems: 'flex-start',
          }}
        >
          <PageHeader eyebrow={t('portal.eyebrow')} title={title} description={description} />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <LanguageSwitcher compact />
            <Button size="sm" variant="secondary" onClick={logout}>
              {t('common.logout')}
            </Button>
          </div>
        </div>

        {showAccountExtras || showPluginRow ? (
          <div
            style={{
              display: 'flex',
              gap: 8,
              overflowX: 'auto',
              marginBottom: 16,
              paddingBottom: 4,
              scrollbarWidth: 'none',
            }}
          >
            {showAccountExtras
              ? ACCOUNT_LINKS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      style={{
                        flex: '0 0 auto',
                        padding: '10px 14px',
                        minHeight: 44,
                        borderRadius: 999,
                        border: active ? 'none' : '1px solid var(--ns-border)',
                        background: active ? 'var(--ns-ink)' : 'var(--ns-surface)',
                        color: active ? 'var(--ns-surface)' : 'var(--ns-ink)',
                        fontWeight: 600,
                        fontSize: 13,
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      {t(item.labelKey)}
                    </Link>
                  );
                })
              : null}
            {pluginMenus.map((m) => {
              const active = pathname === m.href || pathname.startsWith(m.href + '/');
              return (
                <Link
                  key={`${m.href}-${m.label}`}
                  href={m.href}
                  style={{
                    flex: '0 0 auto',
                    padding: '10px 14px',
                    minHeight: 44,
                    borderRadius: 999,
                    border: active ? 'none' : '1px solid var(--ns-border)',
                    background: active ? 'var(--ns-accent)' : 'var(--ns-surface)',
                    color: active ? '#fff' : 'var(--ns-ink)',
                    fontWeight: 600,
                    fontSize: 13,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {m.label}
                </Link>
              );
            })}
          </div>
        ) : null}

        {children}
      </main>

      <nav
        aria-label="Portal"
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 40,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          height: 'calc(64px + env(safe-area-inset-bottom))',
          paddingBottom: 'env(safe-area-inset-bottom)',
          background: 'color-mix(in srgb, var(--ns-surface) 92%, transparent)',
          backdropFilter: 'blur(14px)',
          borderTop: '1px solid var(--ns-border)',
        }}
      >
        {PRIMARY.map((item) => {
          const active =
            item.href === '/portal'
              ? pathname === '/portal'
              : pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                color: active ? 'var(--ns-accent)' : 'var(--ns-muted)',
                textDecoration: 'none',
                fontSize: 11,
                fontWeight: 700,
                minHeight: 44,
              }}
            >
              <Icon name={item.icon} size={22} />
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
    </PortalCtx.Provider>
  );
}

export async function portalFetch(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${getApiBase()}${path}`, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      'x-customer-session': token,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data?.message === 'string' ? data.message : 'Request failed');
  return data;
}
