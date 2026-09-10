import { Suspense } from 'react';
import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniBrowse } from '@/components/miniapp/MiniShopViews';

async function BrowseInner({
  slug,
  categoryId,
}: {
  slug: string;
  categoryId?: string;
}) {
  const catalog = await fetchCatalog(slug);
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Browse">
        <MiniBrowse catalog={catalog} categoryId={categoryId} />
      </MiniAppShell>
    </MiniAppProvider>
  );
}

export default async function TmaBrowsePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  return (
    <Suspense fallback={<div className="tma-loading"><div className="tma-skeleton" /></div>}>
      <BrowseInner slug={slug} categoryId={sp.c} />
    </Suspense>
  );
}
