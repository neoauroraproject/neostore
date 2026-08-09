'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useState } from 'react';
import { Icon, type IconName } from './Icon';

export type NavItem = {
  href: string;
  label: string;
  icon?: IconName;
};

export type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
  defaultOpen?: boolean;
};

export function NavSection({
  group,
  pathname,
  linkAs,
  tone = 'light',
}: {
  group: NavGroup;
  pathname: string;
  linkAs: (props: {
    href: string;
    children: ReactNode;
    style?: CSSProperties;
    className?: string;
  }) => ReactNode;
  tone?: 'light' | 'dark';
}) {
  const activeInGroup = group.items.some(
    (item) => pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href + '/')),
  );
  const [open, setOpen] = useState(group.defaultOpen ?? true);
  const expanded = open || activeInGroup;

  const muted = tone === 'dark' ? 'var(--ns-platform-rail-text)' : 'var(--ns-muted)';
  const ink = tone === 'dark' ? 'var(--ns-platform-rail-active)' : 'var(--ns-ink)';
  const activeBg = tone === 'dark' ? 'rgba(52, 211, 153, 0.14)' : 'var(--ns-accent-soft)';
  const activeColor = tone === 'dark' ? 'var(--ns-platform-accent)' : 'var(--ns-accent-ink)';

  return (
    <div style={{ marginBottom: 8 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 10px',
          border: 'none',
          background: 'transparent',
          color: muted,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          cursor: 'pointer',
        }}
      >
        <span>{group.label}</span>
        <Icon
          name="chevronDown"
          size={14}
          style={{
            transform: expanded ? 'rotate(0deg)' : 'rotate(-90deg)',
            transition: 'transform var(--ns-duration-fast) var(--ns-ease)',
          }}
        />
      </button>
      {expanded ? (
        <div style={{ display: 'grid', gap: 2 }}>
          {group.items.map((item) => {
            const exact = pathname === item.href;
            const nested =
              !exact &&
              item.href.length > 1 &&
              pathname.startsWith(item.href) &&
              (pathname.length === item.href.length || pathname[item.href.length] === '/');
            // Prefer exact matches for dashboard roots so child routes don't all light home
            const isRootDash = /\/w\/[^/]+$/.test(item.href) || item.href === '/platform';
            const active = isRootDash ? exact : exact || nested;
            return (
              <span key={item.href}>
                {linkAs({
                  href: item.href,
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 'var(--ns-radius-sm)',
                    background: active ? activeBg : 'transparent',
                    color: active ? activeColor : ink,
                    fontWeight: active ? 600 : 500,
                    fontSize: 'var(--ns-text-sm)',
                    transition: 'background var(--ns-duration-fast) var(--ns-ease)',
                  },
                  children: (
                    <>
                      {item.icon ? <Icon name={item.icon} size={18} /> : null}
                      {item.label}
                    </>
                  ),
                })}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({
  sidebar,
  topbar,
  children,
  tone = 'light',
  style,
}: {
  sidebar: ReactNode;
  topbar?: ReactNode;
  children: ReactNode;
  tone?: 'light' | 'dark';
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        background: tone === 'dark' ? 'var(--ns-surface)' : 'var(--ns-surface)',
        ...style,
      }}
    >
      <div
        className="ns-app-shell"
        style={{
          display: 'grid',
          gridTemplateColumns: 'var(--ns-sidebar-w) minmax(0, 1fr)',
          minHeight: '100dvh',
        }}
      >
        <aside
          style={{
            position: 'sticky',
            top: 0,
            height: '100dvh',
            overflow: 'auto',
            borderRight: tone === 'dark' ? 'none' : '1px solid var(--ns-border)',
            background: tone === 'dark' ? 'var(--ns-platform-rail)' : 'var(--ns-surface-elevated)',
            padding: '16px 12px',
          }}
        >
          {sidebar}
        </aside>
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {topbar}
          <main
            style={{
              width: 'min(100% - 2rem, var(--ns-admin-max))',
              marginInline: 'auto',
              padding: '24px 0 48px',
              flex: 1,
            }}
          >
            {children}
          </main>
        </div>
      </div>
      <style>{`
        @media (max-width: 959px) {
          .ns-app-shell {
            grid-template-columns: 1fr !important;
          }
          .ns-app-shell > aside {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
