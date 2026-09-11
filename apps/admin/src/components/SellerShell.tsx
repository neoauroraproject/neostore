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
import { LanguageSwitcher } from './LanguageSwitcher';
import { api, workspacePath } from '../lib/api';

function sellerGroups(base: string, t: (k: string) => string): NavGroup[] {
  return [
    {
      id: 'overview',
      label: t('nav.overview'),
      items: [{ href: base, label: t('nav.home'), icon: 'home' }],
    },
    {
      id: 'sell',
      label: t('nav.sell'),
      items: [
        { href: `${base}/orders`, label: t('nav.orders'), icon: 'orders' },
        { href: `${base}/products`, label: t('nav.products'), icon: 'bag' },
        { href: `${base}/customers`, label: t('nav.customers'), icon: 'users' },
      ],
    },
    {
      id: 'catalog',
      label: t('nav.catalog'),
      items: [
        { href: `${base}/categories`, label: t('nav.categories'), icon: 'grid' },
        { href: `${base}/inventory`, label: t('nav.inventory'), icon: 'box' },
      ],
    },
    {
      id: 'money',
      label: t('nav.money'),
      items: [{ href: `${base}/wallet`, label: t('nav.wallet'), icon: 'wallet' }],
    },
    {
      id: 'store',
      label: t('nav.store'),
      items: [
        { href: `${base}/theme`, label: t('nav.theme'), icon: 'palette' },
        { href: `${base}/domains`, label: t('nav.domains'), icon: 'external' },
      ],
    },
    {
      id: 'support',
      label: t('nav.support'),
      items: [{ href: `${base}/tickets`, label: t('nav.tickets'), icon: 'inbox' }],
    },
    {
      id: 'insights',
      label: t('nav.insights'),
      items: [{ href: `${base}/analytics`, label: t('nav.analytics'), icon: 'chart' }],
    },
    {
      id: 'setup',
      label: t('nav.setup'),
      items: [
        { href: `${base}/settings`, label: t('nav.settings'), icon: 'settings' },
        { href: `${base}/developer`, label: t('nav.developer'), icon: 'layers' },
        { href: `${base}/extensions`, label: t('nav.payments'), icon: 'layers' },
      ],
    },
  ];
}

const mobilePrimary = (base: string, t: (k: string) => string): { href: string; label: string; icon: IconName }[] => [
  { href: base, label: t('nav.home'), icon: 'home' },
  { href: `${base}/orders`, label: t('nav.orders'), icon: 'orders' },
  { href: `${base}/products`, label: t('nav.products'), icon: 'bag' },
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
  const { t } = useI18n();
  const [addonMenus, setAddonMenus] = useState<{ label: string; href: string }[]>([]);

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

  useEffect(() => {
    if (!session?.token) return;
    api<{ menus?: { seller?: { label: string; href: string }[] } }>(
      workspacePath(workspaceId, '/extensions'),
      { token: session.token },
    )
      .then((data) => {
        const menus = (data.menus?.seller || []).map((m) => ({
          label: m.label,
          href: String(m.href || '').replace(':workspaceId', workspaceId).replace(':id', workspaceId),
        }));
        setAddonMenus(menus);
      })
      .catch(() => setAddonMenus([]));
  }, [workspaceId, session?.token, pathname]);

  const base = `/w/${workspaceId}`;
  const groups = useMemo(() => {
    const g = sellerGroups(base, t);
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
  }, [base, t, addonMenus]);
  const mobile = useMemo(() => mobilePrimary(base, t), [base, t]);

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
