'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState, Skeleton } from '@neostore/ui';
import { PortalShell, portalFetch, usePortalToken } from '@/components/PortalShell';
import { useI18n } from '@/lib/i18n';

function DashboardBody() {
  const token = usePortalToken();
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    portalFetch('/customer/session', token)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <Skeleton height={180} radius={16} />;
  if (error) return <EmptyState title={t('portal.load_error')} description={error} />;
  if (!data) return null;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card padding={20}>
        <strong style={{ fontSize: 18 }}>{data.customer?.name || data.customer?.email || 'Customer'}</strong>
        <p style={{ margin: '8px 0 0', color: 'var(--ns-muted)', fontSize: 14 }}>
          {data.customer?.email || data.customer?.token}
        </p>
      </Card>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <Card padding={16}>
          <div style={{ color: 'var(--ns-muted)', fontSize: 12, fontWeight: 600 }}>{t('portal.orders_count')}</div>
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{data.orders?.length || 0}</div>
        </Card>
        <Card padding={16}>
          <div style={{ color: 'var(--ns-muted)', fontSize: 12, fontWeight: 600 }}>{t('portal.services_count')}</div>
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>
            {data.entitlements?.length || 0}
          </div>
        </Card>
      </div>
      <Card padding={20}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, gap: 8 }}>
          <strong>{t('portal.recent_orders')}</strong>
          <Link href="/portal/transactions">
            <Button size="sm" variant="ghost">
              {t('common.view_all')}
            </Button>
          </Link>
        </div>
        {(data.orders || []).slice(0, 5).map((o: any) => (
          <div
            key={o.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 0',
              borderTop: '1px solid var(--ns-border)',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>{o.product?.name || o.configName}</div>
              <div style={{ fontSize: 13, color: 'var(--ns-muted)' }}>#{o.trackingCode}</div>
            </div>
            <Badge tone="accent">{o.status}</Badge>
          </div>
        ))}
        {!data.orders?.length ? (
          <p style={{ color: 'var(--ns-muted)', margin: 0 }}>{t('portal.no_orders')}</p>
        ) : null}
      </Card>
    </div>
  );
}

export default function PortalPage() {
  const { t } = useI18n();
  return (
    <Suspense fallback={<main className="ns-container" style={{ paddingTop: 48 }}>{t('common.loading')}</main>}>
      <PortalShell title={t('portal.dashboard_title')} description={t('portal.dashboard_desc')}>
        <DashboardBody />
      </PortalShell>
    </Suspense>
  );
}
