'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AreaChart,
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  PageHeader,
  Skeleton,
  StatusBadge,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from '@neostore/ui';
import { SellerShell, useSellerSession } from '../../../components/SellerShell';
import { api, workspacePath } from '../../../lib/api';

function money(n: number | undefined | null) {
  const v = Number(n || 0);
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export default function SellerDashboardPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params.workspaceId;
  const session = useSellerSession(workspaceId);
  const [dash, setDash] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.token || !workspaceId) return;
    setLoading(true);
    setError('');
    Promise.all([
      api(workspacePath(workspaceId, '/dashboard'), { token: session.token }),
      api(workspacePath(workspaceId, '/analytics?range=7d&groupBy=day'), { token: session.token }),
    ])
      .then(([d, a]) => {
        setDash(d);
        setAnalytics(a);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [session?.token, workspaceId]);

  const points: { date: string; revenue: number; orders: number }[] = analytics?.points || [];
  const storefrontHref = dash?.slug ? `/${dash.slug}` : '/';

  const quickActions = [
    { href: `/w/${workspaceId}/products/new`, label: 'Add product', icon: 'plus' as const },
    { href: `/w/${workspaceId}/orders`, label: 'View orders', icon: 'orders' as const },
    { href: `/w/${workspaceId}/inventory`, label: 'Manage inventory', icon: 'box' as const },
    { href: storefrontHref, label: 'Open storefront', icon: 'external' as const, external: true },
  ];

  return (
    <SellerShell workspaceId={workspaceId}>
      <PageHeader
        eyebrow="Overview"
        title="Home"
        description="Revenue, fulfillment, and store health at a glance."
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link href={`/w/${workspaceId}/analytics`}>
              <Button size="sm" variant="secondary">
                Analytics
              </Button>
            </Link>
            <Link href={`/w/${workspaceId}/products/new`}>
              <Button size="sm">Add product</Button>
            </Link>
          </div>
        }
      />

      {loading ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} height={96} radius={16} />
            ))}
          </div>
          <Skeleton height={220} radius={16} />
          <Skeleton height={180} radius={16} />
        </div>
      ) : null}

      {!loading && error ? (
        <EmptyState
          icon="alert"
          title="Dashboard unavailable"
          description={error}
          action={
            <Button size="sm" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {!loading && !error && dash ? (
        <>
          {dash.launch && !dash.launch.ready ? (
            <Card padding={20} style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>Launch checklist</strong>
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
                    Finish these steps to publish your store ({dash.launch.stepsComplete}/{dash.launch.stepsTotal}).
                  </p>
                </div>
                <Badge tone={dash.launch.ready ? 'success' : 'warning'}>
                  {dash.launch.ready ? 'Ready' : 'In progress'}
                </Badge>
              </div>
              <ul style={{ margin: '14px 0 0', paddingInlineStart: 18, display: 'grid', gap: 8, fontSize: 13 }}>
                {[
                  { ok: dash.launch.logo, label: 'Add logo / branding', href: `/w/${workspaceId}/theme` },
                  { ok: dash.launch.theme, label: 'Publish theme', href: `/w/${workspaceId}/theme` },
                  { ok: dash.launch.payment, label: 'Activate a payment method', href: `/w/${workspaceId}/extensions` },
                  { ok: dash.launch.product, label: 'Add at least one product', href: `/w/${workspaceId}/products/new` },
                  { ok: dash.launch.published, label: 'Store is enabled', href: `/w/${workspaceId}/settings` },
                  { ok: dash.launch.telegram, label: 'Connect Telegram bot (optional)', href: `/w/${workspaceId}/settings` },
                  { ok: dash.launch.domain, label: 'Custom domain (optional)', href: `/w/${workspaceId}/domains` },
                ].map((s) => (
                  <li key={s.label} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Badge tone={s.ok ? 'success' : 'warning'} style={{ minWidth: 52 }}>
                      {s.ok ? 'Done' : 'Todo'}
                    </Badge>
                    <Link href={s.href} style={{ fontWeight: 600 }}>
                      {s.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
              marginBottom: 16,
            }}
          >
            {[
              { label: 'Revenue', value: money(dash.revenue), hint: 'Completed' },
              { label: 'Orders', value: dash.orders ?? 0 },
              { label: 'Customers', value: dash.customers ?? 0 },
              { label: 'Products', value: dash.products ?? 0 },
              {
                label: 'Available balance',
                value: money(dash.wallet?.availableBalance),
                hint: 'Ready to pay out',
                accent: true,
              },
              {
                label: 'Pending',
                value: money(dash.wallet?.pendingBalance),
                hint: 'Open orders',
              },
            ].map((s) => (
              <Card key={s.label} padding={18}>
                <p style={{ margin: 0, color: 'var(--ns-muted)', fontSize: 12, fontWeight: 600 }}>{s.label}</p>
                <p
                  style={{
                    margin: '8px 0 0',
                    fontSize: 26,
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    fontFamily: 'var(--ns-font-display)',
                    color: s.accent ? 'var(--ns-accent-ink)' : 'var(--ns-ink)',
                  }}
                >
                  {s.value}
                </p>
                {s.hint ? (
                  <p style={{ margin: '6px 0 0', fontSize: 11, color: 'var(--ns-faint)' }}>{s.hint}</p>
                ) : null}
              </Card>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gap: 8,
              gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
              marginBottom: 20,
            }}
          >
            {quickActions.map((a) => {
              const inner = (
                <Card variant="interactive" padding={14} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: 'var(--ns-accent-soft)',
                      color: 'var(--ns-accent-ink)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    <Icon name={a.icon} size={18} />
                  </span>
                  <strong style={{ fontSize: 13 }}>{a.label}</strong>
                </Card>
              );
              return a.external ? (
                <a key={a.label} href={a.href} target="_blank" rel="noreferrer">
                  {inner}
                </a>
              ) : (
                <Link key={a.label} href={a.href}>
                  {inner}
                </Link>
              );
            })}
          </div>

          <div
            style={{
              display: 'grid',
              gap: 16,
              gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)',
              marginBottom: 16,
            }}
            className="ns-dash-grid"
          >
            <Card padding={20}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, gap: 12 }}>
                <div>
                  <strong>Revenue · 7 days</strong>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ns-muted)' }}>
                    From analytics API
                  </p>
                </div>
                <Badge tone="accent">{dash.slug || 'store'}</Badge>
              </div>
              {points.length ? (
                <AreaChart points={points as unknown as Array<Record<string, unknown>>} valueKey="revenue" height={200} />
              ) : (
                <EmptyState
                  icon="chart"
                  title="No revenue points yet"
                  description="Completed orders will fill this chart."
                />
              )}
            </Card>

            <Card padding={20}>
              <strong>Product performance</strong>
              <p style={{ margin: '4px 0 14px', fontSize: 13, color: 'var(--ns-muted)' }}>
                Top settled products
              </p>
              {(dash.topProducts || []).length === 0 ? (
                <EmptyState icon="bag" title="No sales yet" description="Publish products and fulfill orders." />
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {dash.topProducts.map((p: any) => (
                    <Link
                      key={p.productId}
                      href={`/w/${workspaceId}/products/${p.productId}`}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '10px 12px',
                        borderRadius: 12,
                        background: 'var(--ns-surface-sunken)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--ns-muted)' }}>{p.orders} orders</div>
                      </div>
                      <div style={{ fontWeight: 700 }}>{money(p.revenue)}</div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card padding={0}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '16px 18px',
                borderBottom: '1px solid var(--ns-border)',
              }}
            >
              <strong>Recent orders</strong>
              <Link href={`/w/${workspaceId}/orders`}>
                <Button size="sm" variant="ghost">
                  View all
                </Button>
              </Link>
            </div>
            {(dash.recentOrders || []).length === 0 ? (
              <EmptyState icon="orders" title="No orders yet" description="Orders appear after customer checkout." />
            ) : (
              <Table>
                <THead>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th>Product</Th>
                  <Th>Status</Th>
                  <Th>Amount</Th>
                </THead>
                <TBody>
                  {dash.recentOrders.map((o: any) => (
                    <Tr key={o.id}>
                      <Td>
                        <Link href={`/w/${workspaceId}/orders/${o.id}`} style={{ fontWeight: 600 }}>
                          {o.code}
                        </Link>
                      </Td>
                      <Td style={{ color: 'var(--ns-muted)' }}>{o.customerLabel}</Td>
                      <Td>{o.productName || '—'}</Td>
                      <Td>
                        <StatusBadge status={String(o.status)} />
                      </Td>
                      <Td>
                        {money(o.amount)} {o.currency || 'USD'}
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            )}
          </Card>

          <style>{`
            @media (max-width: 900px) {
              .ns-dash-grid { grid-template-columns: 1fr !important; }
            }
          `}</style>
        </>
      ) : null}
    </SellerShell>
  );
}
