'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Icon, type IconName } from '@neostore/ui';
import { haptic, getWebApp, miniAppPath } from '@/lib/telegram-webapp';
import { useMiniApp } from './MiniAppProvider';

const tabs: { id: string; label: string; icon: IconName; suffix: string }[] = [
  { id: 'shop', label: 'Shop', icon: 'home', suffix: '' },
  { id: 'browse', label: 'Browse', icon: 'grid', suffix: '/browse' },
  { id: 'orders', label: 'Orders', icon: 'orders', suffix: '/orders' },
  { id: 'account', label: 'Account', icon: 'user', suffix: '/account' },
];

export function MiniAppShell({
  slug,
  storeTitle,
  children,
  title,
  showBack,
}: {
  slug: string;
  storeTitle: string;
  children: ReactNode;
  title?: string;
  showBack?: boolean;
}) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const { ready, error } = useMiniApp();
  const base = miniAppPath(slug);
  const deep = Boolean(showBack || pathname.includes('/p/') || pathname.includes('/checkout'));

  useEffect(() => {
    const wa = getWebApp();
    const back = wa?.BackButton;
    if (!back) return;
    const onBack = () => {
      haptic('light');
      router.back();
    };
    if (deep) {
      back.show();
      back.onClick(onBack);
    } else {
      back.hide();
    }
    return () => {
      try {
        back.offClick(onBack);
        back.hide();
      } catch {
        /* ignore */
      }
    };
  }, [deep, router]);

  return (
    <div className="tma-root">
      <header className="tma-top">
        <div className="tma-brand">
          <span className="tma-brand-mark" aria-hidden />
          <div style={{ minWidth: 0 }}>
            <div className="tma-brand-name">{storeTitle}</div>
            {title ? <div className="tma-brand-sub">{title}</div> : null}
          </div>
        </div>
      </header>

      {!ready ? (
        <div className="tma-loading" role="status">
          <div className="tma-skeleton" />
          <div className="tma-skeleton" style={{ width: '70%' }} />
        </div>
      ) : null}

      {error ? (
        <div className="tma-banner" role="alert">
          {error}
        </div>
      ) : null}

      <main className="tma-main">{children}</main>

      {!deep ? (
        <nav className="tma-tabbar" aria-label="Main">
          {tabs.map((t) => {
            const href = `${base}${t.suffix}`;
            const active =
              t.suffix === ''
                ? pathname === base || pathname === `${base}/`
                : pathname.startsWith(href);
            return (
              <Link
                key={t.id}
                href={href}
                className={`tma-tab${active ? ' is-active' : ''}`}
                onClick={() => haptic('select')}
                aria-current={active ? 'page' : undefined}
              >
                <Icon name={t.icon} size={22} />
                <span>{t.label}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      <style jsx global>{`
        html[data-tma='1'] body {
          background: var(--tma-bg, #f8fafc);
          color: var(--tma-ink, #1e293b);
          font-family: 'Exo 2', 'Plus Jakarta Sans', system-ui, sans-serif;
          overscroll-behavior: none;
        }
        .tma-root {
          min-height: 100dvh;
          background: var(--tma-bg, #f8fafc);
          color: var(--tma-ink, #1e293b);
          padding-bottom: calc(72px + var(--tma-safe-bottom, 0px));
        }
        .tma-top {
          position: sticky;
          top: 0;
          z-index: 30;
          padding: 14px 16px 12px;
          background: color-mix(in srgb, var(--tma-bg, #f8fafc) 88%, transparent);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid var(--tma-border, rgba(15, 23, 42, 0.08));
        }
        .tma-brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .tma-brand-mark {
          width: 36px;
          height: 36px;
          border-radius: 12px;
          background: linear-gradient(145deg, var(--tma-accent, #3b82f6), var(--tma-cta, #f97316));
          flex-shrink: 0;
        }
        .tma-brand-name {
          font-family: Syne, 'Exo 2', sans-serif;
          font-weight: 800;
          font-size: 17px;
          letter-spacing: -0.02em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .tma-brand-sub {
          font-size: 12px;
          color: var(--tma-muted, #64748b);
          margin-top: 1px;
        }
        .tma-main {
          padding: 16px 16px 24px;
          animation: tmaIn 220ms ease-out;
        }
        @keyframes tmaIn {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tma-main {
            animation: none;
          }
        }
        .tma-tabbar {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 40;
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 2px;
          padding: 8px 8px calc(8px + var(--tma-safe-bottom, 0px));
          background: color-mix(in srgb, var(--tma-surface, #fff) 92%, transparent);
          backdrop-filter: blur(16px);
          border-top: 1px solid var(--tma-border, rgba(15, 23, 42, 0.08));
        }
        .tma-tab {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          min-height: 48px;
          border-radius: 14px;
          color: var(--tma-muted, #64748b);
          text-decoration: none;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: color 180ms ease, background 180ms ease, transform 150ms ease;
        }
        .tma-tab:active {
          transform: scale(0.96);
        }
        .tma-tab.is-active {
          color: var(--tma-accent, #3b82f6);
          background: color-mix(in srgb, var(--tma-accent, #3b82f6) 12%, transparent);
        }
        .tma-banner {
          margin: 12px 16px 0;
          padding: 12px 14px;
          border-radius: 14px;
          background: color-mix(in srgb, #f97316 16%, var(--tma-surface, #fff));
          color: var(--tma-ink, #1e293b);
          font-size: 13px;
          line-height: 1.45;
        }
        .tma-loading {
          padding: 16px;
          display: grid;
          gap: 10px;
        }
        .tma-skeleton {
          height: 72px;
          border-radius: 16px;
          background: linear-gradient(
            90deg,
            color-mix(in srgb, var(--tma-muted, #64748b) 12%, transparent),
            color-mix(in srgb, var(--tma-muted, #64748b) 22%, transparent),
            color-mix(in srgb, var(--tma-muted, #64748b) 12%, transparent)
          );
          background-size: 200% 100%;
          animation: tmaShimmer 1.2s ease-in-out infinite;
        }
        @keyframes tmaShimmer {
          0% {
            background-position: 100% 0;
          }
          100% {
            background-position: -100% 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tma-skeleton {
            animation: none;
          }
        }
        .tma-card {
          background: var(--tma-surface, #fff);
          border: 1px solid var(--tma-border, rgba(15, 23, 42, 0.08));
          border-radius: 18px;
          overflow: hidden;
          transition: transform 180ms ease, box-shadow 180ms ease;
          cursor: pointer;
          text-decoration: none;
          color: inherit;
          display: block;
        }
        .tma-card:active {
          transform: scale(0.985);
        }
        .tma-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }
        .tma-chip-row {
          display: flex;
          gap: 8px;
          overflow-x: auto;
          padding-bottom: 4px;
          margin: 0 -4px 16px;
          scrollbar-width: none;
        }
        .tma-chip-row::-webkit-scrollbar {
          display: none;
        }
        .tma-chip {
          flex: 0 0 auto;
          padding: 10px 14px;
          border-radius: 999px;
          border: 1px solid var(--tma-border, rgba(15, 23, 42, 0.08));
          background: var(--tma-surface, #fff);
          color: var(--tma-ink, #1e293b);
          font-size: 13px;
          font-weight: 600;
          text-decoration: none;
          min-height: 44px;
          display: inline-flex;
          align-items: center;
          cursor: pointer;
          transition: background 180ms ease, color 180ms ease;
        }
        .tma-chip.is-active {
          background: var(--tma-accent, #3b82f6);
          color: var(--tma-accent-ink, #fff);
          border-color: transparent;
        }
        .tma-cta {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 48px;
          width: 100%;
          padding: 0 18px;
          border: none;
          border-radius: 14px;
          background: var(--tma-cta, #f97316);
          color: var(--tma-cta-ink, #fff);
          font-weight: 700;
          font-size: 15px;
          cursor: pointer;
          transition: transform 150ms ease, opacity 150ms ease;
        }
        .tma-cta:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .tma-cta:not(:disabled):active {
          transform: scale(0.98);
        }
        .tma-section-title {
          font-family: Syne, 'Exo 2', sans-serif;
          font-weight: 800;
          font-size: 22px;
          letter-spacing: -0.03em;
          margin: 0 0 12px;
        }
        .tma-muted {
          color: var(--tma-muted, #64748b);
          font-size: 13px;
          line-height: 1.5;
        }
      `}</style>
    </div>
  );
}
