import type { Metadata } from 'next';
import { ProductDetailView, ProductNotFound } from '@/components/ProductDetailView';
import { fetchCatalog } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}): Promise<Metadata> {
  const { slug, productId } = await params;
  try {
    const catalog = await fetchCatalog(slug);
    const product = catalog.products.find((p) => p.id === productId);
    if (!product) return { title: 'Product not found' };
    const description =
      (product.description && String(product.description).slice(0, 160)) ||
      `${product.name} at ${catalog.store.title}`;
    return {
      title: product.name,
      description,
      openGraph: {
        title: product.name,
        description,
        ...(product.imageUrl ? { images: [{ url: product.imageUrl }] } : {}),
      },
    };
  } catch {
    return { title: 'Product' };
  }
}

export default async function SlugProductPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const catalog = await fetchCatalog(slug);
  const product = catalog.products.find((p) => p.id === productId);
  if (!product) {
    return <ProductNotFound storeTitle={catalog.store.title} storeSlug={catalog.store.slug} isPrimary={false} />;
  }
  return <ProductDetailView catalog={catalog} product={product} isPrimary={false} />;
}
