'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, Card, Icon, PageHeader, Skeleton, type IconName } from '@neostore/ui';
import { api } from '../../lib/api';
import { loadSession } from '../../lib/session';

/** Only real workflows — incomplete surfaces stay off the home grid. */
const modules: {
  title: string;
  desc: string;
  href: string;
  icon: IconName;
  countKey?: 'pendingSellers' | 'openTickets' | 'sellerCount';
}[] = [
  {
    title: 'Sellers',
    desc: 'Applications, approve or suspend workspaces.',
    href: '/platform/sellers',
    icon: 'store',
    countKey: 'pendingSellers',
  },
  {
    title: 'Settlements',
    desc: 'Pay out available seller balances.',
    href: '/platform/settlements',
    icon: 'chart',
  },
  {
    title: 'Wallets',
    desc: 'See available balances across stores.',
    href: '/platform/wallets',
    icon: 'wallet',
    countKey: 'sellerCount',
  },
  {
    title: 'Tickets',
    desc: 'Marketplace support queue.',
    href: '/platform/tickets',
    icon: 'inbox',
    countKey: 'openTickets',
  },
  {
    title: 'Plugins',
    desc: 'Upload ZIP packages and manage add-ons.',
    href: '/platform/extensions',
    icon: 'layers',
  },
  {
    title: 'Updates',
    desc: 'Check and apply platform releases.',
    href: '/platform/updates',
    icon: 'refresh',
  },
  {
    title: 'Settings',
    desc: 'Mail, sign-in, and store defaults.',
    href: '/platform/settings',
    icon: 'settings',
  },
];

type Counts = {
  pendingSellers: number | null;
  openTickets: number | null;
  sellerCount: number | null;
};

function countLabel(key: NonNullable<(typeof modules)[number]['countKey']>, counts: Counts) {
  const n = counts[key];
  if (n == null) return null;
  if (key === 'pendingSellers') return n === 0 ? 'No pending applications' : `${n} pending`;
  if (key === 'openTickets') return n === 0 ? 'No open tickets' : `${n} tickets`;
  if (key === 'sellerCount') return n === 0 ? 'No seller wallets yet' : `${n} stores`;
  return null;
}

export default function PlatformHome() {
  const [counts, setCounts] = useState<Counts>({
    pendingSellers: null,
    openTickets: null,
    sellerCount: null,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const s = loadSession();
    if (!s?.token) {
      setLoading(false);
      return;
    }
    const token = s.token;
    Promise.allSettled([
      api<any[]>('/admin/platform/applications', { token }),
      api<any[]>('/admin/platform/tickets', { token }),
      api<any[]>('/admin/platform/sellers', { token }),
    ])
      .then(([appsRes, ticketsRes, sellersRes]) => {
        const apps = appsRes.status === 'fulfilled' && Array.isArray(appsRes.value) ? appsRes.value : [];
        const tickets =
          ticketsRes.status === 'fulfilled' && Array.isArray(ticketsRes.value) ? ticketsRes.value : [];
        const sellers =
          sellersRes.status === 'fulfilled' && Array.isArray(sellersRes.value) ? sellersRes.value : [];
        setCounts({
          pendingSellers:
            appsRes.status === 'fulfilled'
              ? apps.filter((a) => String(a.status).toLowerCase() === 'pending').length
              : null,
          openTickets: ticketsRes.status === 'fulfilled' ? tickets.length : null,
          sellerCount: sellersRes.status === 'fulfilled' ? sellers.length : null,
        });
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Home"
        description="Operate the marketplace — sellers, money, support, and system health."
      />
      {loading ? (
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={140} radius={16} />
          ))}
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
          }}
        >
          {modules.map((m) => {
            const hint = m.countKey ? countLabel(m.countKey, counts) : null;
            return (
              <Link key={m.href} href={m.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Card padding={18} style={{ height: '100%', transition: 'border-color 120ms ease' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <Icon name={m.icon} size={18} />
                    <strong style={{ fontFamily: 'var(--ns-font-display)' }}>{m.title}</strong>
                  </div>
                  <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 13, lineHeight: 1.45 }}>{m.desc}</p>
                  {hint ? (
                    <p style={{ margin: '10px 0 0', fontSize: 13, fontWeight: 600 }}>{hint}</p>
                  ) : null}
                  <div style={{ marginTop: 14 }}>
                    <Button size="sm" variant="secondary">
                      Open
                    </Button>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
