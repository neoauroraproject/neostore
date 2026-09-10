import { Suspense } from 'react';
import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniOrders } from '@/components/miniapp/MiniOrdersAccount';

export default async function TmaOrdersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const catalog = await fetchCatalog(slug);
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Orders">
        <Suspense fallback={<div className="tma-skeleton" />}>
          <MiniOrders slug={slug} />
        </Suspense>
      </MiniAppShell>
    </MiniAppProvider>
  );
}
