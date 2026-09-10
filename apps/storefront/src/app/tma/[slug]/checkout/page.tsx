import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniCheckout } from '@/components/miniapp/MiniCheckout';

async function CheckoutInner({ slug, productId }: { slug: string; productId: string }) {
  const catalog = await fetchCatalog(slug);
  const product = catalog.products.find((p) => p.id === productId);
  if (!product) notFound();
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Checkout" showBack>
        <MiniCheckout catalog={catalog} product={product} />
      </MiniAppShell>
    </MiniAppProvider>
  );
}

export default async function TmaCheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ product?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  if (!sp.product) notFound();
  return (
    <Suspense fallback={<div className="tma-loading"><div className="tma-skeleton" /></div>}>
      <CheckoutInner slug={slug} productId={sp.product} />
    </Suspense>
  );
}
