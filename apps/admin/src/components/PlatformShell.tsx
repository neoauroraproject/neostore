'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AppShell,
  Button,
  Dialog,
  Icon,
  NavSection,
  type NavGroup,
  type IconName,
} from '@neostore/ui';
import { RoleSwitcher } from './AdminChrome';
import {
  type ActiveContext,
  type AuthSession,
  clearSession,
  loadSession,
  saveContext,
} from '../lib/session';
import { useI18n } from '../lib/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { api } from '../lib/api';

function platformGroups(t: (k: string) => string): NavGroup[] {
  return [
    {
      id: 'home',
      label: t('nav.home'),
      items: [{ href: '/platform', label: t('nav.overview'), icon: 'home' }],
    },
    {
      id: 'ops',
      label: t('nav.marketplace'),
      items: [
        { href: '/platform/sellers', label: t('nav.sellers'), icon: 'store' },
        { href: '/platform/tickets', label: t('nav.tickets'), icon: 'inbox' },
        { href: '/platform/extensions', label: t('nav.plugins'), icon: 'layers' },
      ],
    },
    {
      id: 'money',
      label: t('nav.money'),
      items: [
        { href: '/platform/payments', label: t('nav.platform_payments'), icon: 'credit' },
        { href: '/platform/settlements', label: t('nav.settlements'), icon: 'chart' },
        { href: '/platform/wallets', label: t('nav.wallets'), icon: 'wallet' },
      ],
    },
    {
      id: 'system',
      label: t('nav.system'),
      items: [
        { href: '/platform/updates', label: t('nav.updates'), icon: 'refresh' },
        { href: '/platform/billing', label: t('nav.plans'), icon: 'wallet' },
        { href: '/platform/product-policy', label: t('nav.policy'), icon: 'shield' },
        { href: '/platform/security', label: t('nav.audit'), icon: 'lock' },
        { href: '/platform/settings', label: t('nav.settings'), icon: 'settings' },
      ],
    },
  ];
}

const mobilePrimary = (t: (k: string) => string): { href: string; label: string; icon: IconName }[] => [
  { href: '/platform', label: t('nav.home'), icon: 'home' },
  { href: '/platform/sellers', label: t('nav.sellers'), icon: 'store' },
  { href: '/platform/extensions', label: t('nav.plugins'), icon: 'layers' },
  { href: '/platform/tickets', label: t('nav.tickets'), icon: 'inbox' },
];

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const { t } = useI18n();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [context, setContext] = useState<ActiveContext>({ kind: 'platform' });
  const [ready, setReady] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [addonMenus, setAddonMenus] = useState<{ label: string; href: string }[]>([]);
  const groups = useMemo(() => {
    const g = platformGroups(t);
    if (addonMenus.length) {
      g.push({
        id: 'addons',
        label: t('nav.addons'),
        items: addonMenus.map((m) => ({
          href: m.href,
          label: m.label,
          icon: 'layers' as IconName,
        })),
      });
    }
    return g;
  }, [t, addonMenus]);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token || s.role !== 'super_admin') {
      router.replace('/');
      return;
    }
    setSession(s);
    const ctx: ActiveContext = { kind: 'platform' };
    saveContext(ctx);
    setContext(ctx);
    setReady(true);
  }, [router]);

  useEffect(() => {
    if (!session?.token) return;
    api<{ menus?: { platform?: { label: string; href: string }[] } }>('/admin/extensions', {
      token: session.token,
    })
      .then((data) => setAddonMenus(data.menus?.platform || []))
      .catch(() => setAddonMenus([]));
  }, [session?.token, pathname]);

  function logout() {
    clearSession();
    router.replace('/');
  }

  function onContext(ctx: ActiveContext) {
    setContext(ctx);
    saveContext(ctx);
    if (ctx.kind === 'customer') {
      window.location.href = '/portal';
      return;
    }
    if (ctx.kind === 'seller') {
      router.push(`/w/${ctx.workspaceId}`);
      return;
    }
    if (ctx.kind === 'platform') router.push('/platform');
  }

  if (!ready || !session) {
    return (
      <div className="ns-container" style={{ paddingTop: 48, color: 'var(--ns-muted)' }}>
        Loading platform…
      </div>
    );
  }

  const sidebar = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px 20px' }}>
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            background: 'var(--ns-platform-accent)',
            color: 'var(--ns-ink)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name="shield" size={16} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontFamily: 'var(--ns-font-display)',
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color: '#fff',
            }}
          >
            Platform
          </div>
          <div style={{ fontSize: 12, color: 'var(--ns-platform-rail-text)' }}>Control center</div>
        </div>
      </div>
      {groups.map((g) => (
        <NavSection
          key={g.id}
          group={g}
          pathname={pathname}
          tone="dark"
          linkAs={({ href, children, style }) => (
            <Link href={href} style={style}>
              {children}
            </Link>
          )}
        />
      ))}
    </>
  );

  const topbar = (
    <header
      style={{
        height: 64,
        borderBottom: '1px solid var(--ns-border)',
        display: 'flex',
        alignItems: 'center',
        background: 'rgba(243,245,247,0.92)',
        backdropFilter: 'blur(12px)',
        position: 'sticky',
        top: 0,
        zIndex: 20,
        padding: '0 16px',
      }}
    >
      <div
        style={{
          width: 'min(100%, var(--ns-admin-max))',
          marginInline: 'auto',
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'center',
        }}
      >
        <div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--ns-faint)',
            }}
          >
            Super Admin
          </div>
          <strong style={{ fontFamily: 'var(--ns-font-display)', letterSpacing: '-0.03em' }}>
            Marketplace ops
          </strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <LanguageSwitcher compact />
          <RoleSwitcher session={session} context={context} onChange={onContext} />
          <Button variant="secondary" size="sm" onClick={logout}>
            {t('common.logout')}
          </Button>
        </div>
      </div>
    </header>
  );

  return (
    <>
      <AppShell sidebar={sidebar} topbar={topbar} tone="dark">
        <div style={{ paddingBottom: 72 }}>{children}</div>
      </AppShell>

      <nav
        className="ns-platform-mobile-nav"
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 30,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          height: 'calc(64px + env(safe-area-inset-bottom))',
          paddingBottom: 'env(safe-area-inset-bottom)',
          background: 'var(--ns-platform-rail)',
          borderTop: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        {mobilePrimary(t).map((item) => {
          const active =
            item.href === '/platform'
              ? pathname === '/platform'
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
                fontSize: 11,
                fontWeight: 600,
                color: active ? 'var(--ns-platform-accent)' : 'var(--ns-platform-rail-text)',
              }}
            >
              <Icon name={item.icon} size={20} />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--ns-platform-rail-text)',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <Icon name="more" size={20} />
          More
        </button>
      </nav>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="Platform menu">
        <div style={{ display: 'grid', gap: 6, maxHeight: '60dvh', overflow: 'auto' }}>
          {groups.flatMap((g) =>
            g.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 10px',
                  borderRadius: 10,
                  background: 'var(--ns-surface-sunken)',
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                {item.icon ? <Icon name={item.icon} size={18} /> : null}
                {item.label}
              </Link>
            )),
          )}
        </div>
      </Dialog>

      <style>{`
        @media (min-width: 960px) {
          .ns-platform-mobile-nav { display: none !important; }
        }
      `}</style>
    </>
  );
}
