import { notFound } from 'next/navigation';
import { fetchCatalog } from '@/lib/catalog';
import { MiniAppProvider } from '@/components/miniapp/MiniAppProvider';
import { MiniAppShell } from '@/components/miniapp/MiniAppShell';
import { MiniProductDetail } from '@/components/miniapp/MiniCheckout';

export default async function TmaProductPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const catalog = await fetchCatalog(slug);
  const product = catalog.products.find((p) => p.id === productId);
  if (!product) notFound();
  return (
    <MiniAppProvider slug={slug}>
      <MiniAppShell slug={slug} storeTitle={catalog.store.title} title="Product" showBack>
        <MiniProductDetail catalog={catalog} product={product} />
      </MiniAppShell>
    </MiniAppProvider>
  );
}
