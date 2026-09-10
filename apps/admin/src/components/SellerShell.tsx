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
import { requireWorkspace } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Locale } from '@neostore/i18n';

function sellerGroups(base: string): NavGroup[] {
  return [
    {
      id: 'overview',
      label: 'Overview',
      items: [{ href: base, label: 'Home', icon: 'home' }],
    },
    {
      id: 'sell',
      label: 'Sell',
      items: [
        { href: `${base}/orders`, label: 'Orders', icon: 'orders' },
        { href: `${base}/products`, label: 'Products', icon: 'bag' },
        { href: `${base}/customers`, label: 'Customers', icon: 'users' },
      ],
    },
    {
      id: 'catalog',
      label: 'Catalog',
      items: [
        { href: `${base}/categories`, label: 'Categories', icon: 'grid' },
        { href: `${base}/inventory`, label: 'Inventory', icon: 'box' },
      ],
    },
    {
      id: 'money',
      label: 'Money',
      items: [{ href: `${base}/wallet`, label: 'Wallet', icon: 'wallet' }],
    },
    {
      id: 'store',
      label: 'Store',
      items: [
        { href: `${base}/theme`, label: 'Theme', icon: 'palette' },
        { href: `${base}/domains`, label: 'Domain', icon: 'external' },
      ],
    },
    {
      id: 'support',
      label: 'Support',
      items: [{ href: `${base}/tickets`, label: 'Tickets', icon: 'inbox' }],
    },
    {
      id: 'insights',
      label: 'Insights',
      items: [{ href: `${base}/analytics`, label: 'Analytics', icon: 'chart' }],
    },
    {
      id: 'setup',
      label: 'Setup',
      items: [
        { href: `${base}/settings`, label: 'Settings', icon: 'settings' },
        { href: `${base}/developer`, label: 'Developer', icon: 'layers' },
        { href: `${base}/extensions`, label: 'Payments & add-ons', icon: 'layers' },
      ],
    },
  ];
}

const mobilePrimary = (base: string): { href: string; label: string; icon: IconName }[] => [
  { href: base, label: 'Home', icon: 'home' },
  { href: `${base}/orders`, label: 'Orders', icon: 'orders' },
  { href: `${base}/products`, label: 'Products', icon: 'bag' },
];

export function SellerShell({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const [session, setSession] = useState<AuthSession | null>(null);
  const [context, setContext] = useState<ActiveContext>({ kind: 'seller', workspaceId });
  const [ready, setReady] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const { locale, setLocale, t } = useI18n();

  useEffect(() => {
    const s = loadSession();
    if (!s || !requireWorkspace(s, workspaceId)) {
      router.replace('/');
      return;
    }
    setSession(s);
    const ctx: ActiveContext = {
      kind: 'seller',
      workspaceId,
      workspaceName: s.workspaces.find((w) => w.id === workspaceId)?.name,
      workspaceSlug: s.workspaces.find((w) => w.id === workspaceId)?.slug,
    };
    saveContext(ctx);
    setContext(ctx);
    setReady(true);
  }, [workspaceId, router]);

  const base = `/w/${workspaceId}`;
  const groups = useMemo(() => sellerGroups(base), [base]);
  const mobile = useMemo(() => mobilePrimary(base), [base]);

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
    if (ctx.kind === 'platform') {
      router.push('/platform');
      return;
    }
    if (ctx.kind === 'seller' && ctx.workspaceId !== workspaceId) {
      router.push(`/w/${ctx.workspaceId}`);
    }
  }

  if (!ready || !session) {
    return (
      <div className="ns-container" style={{ paddingTop: 48, color: 'var(--ns-muted)' }}>
        Loading console…
      </div>
    );
  }

  const workspaceName =
    context.kind === 'seller'
      ? context.workspaceName || context.workspaceSlug || 'Workspace'
      : 'Workspace';

  const sidebar = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px 20px' }}>
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            background: 'var(--ns-ink)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <Icon name="store" size={16} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--ns-font-display)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            Seller
          </div>
          <div
            style={{
              fontSize: 12,
              color: 'var(--ns-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {workspaceName}
          </div>
        </div>
      </div>
      {groups.map((g) => (
        <NavSection
          key={g.id}
          group={g}
          pathname={pathname}
          tone="light"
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
        background: 'rgba(255,255,255,0.92)',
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
        <strong style={{ fontFamily: 'var(--ns-font-display)', letterSpacing: '-0.03em' }}>{workspaceName}</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
            <span style={{ color: 'var(--ns-muted)' }}>{t('common.language')}</span>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              style={{
                height: 32,
                borderRadius: 8,
                border: '1px solid var(--ns-border)',
                paddingInline: 8,
                background: 'var(--ns-surface)',
              }}
            >
              <option value="en">English</option>
              <option value="fa">فارسی</option>
              <option value="ar">العربية</option>
            </select>
          </label>
          <RoleSwitcher session={session} context={context} onChange={onContext} />
          <Button variant="secondary" size="sm" onClick={logout}>
            Sign out
          </Button>
        </div>
      </div>
    </header>
  );

  return (
    <>
      <AppShell sidebar={sidebar} topbar={topbar} tone="light">
        <div style={{ paddingBottom: 72 }}>{children}</div>
      </AppShell>

      <nav
        className="ns-seller-mobile-nav"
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
          background: 'rgba(255,255,255,0.94)',
          backdropFilter: 'blur(14px)',
          borderTop: '1px solid var(--ns-border)',
        }}
      >
        {mobile.map((item) => {
          const active =
            item.href === base ? pathname === base : pathname === item.href || pathname.startsWith(item.href + '/');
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
                color: active ? 'var(--ns-accent-ink)' : 'var(--ns-faint)',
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
            color: 'var(--ns-faint)',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <Icon name="more" size={20} />
          More
        </button>
      </nav>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="Seller menu" description={workspaceName}>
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
          .ns-seller-mobile-nav { display: none !important; }
        }
        @media (max-width: 959px) {
          .ns-app-shell > main {
            padding-bottom: 24px !important;
          }
        }
      `}</style>
    </>
  );
}

export function useSellerSession(workspaceId: string) {
  const [session, setSession] = useState<AuthSession | null>(null);
  useEffect(() => {
    setSession(loadSession());
  }, [workspaceId]);
  return session;
}
