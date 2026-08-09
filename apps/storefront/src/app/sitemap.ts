import type { MetadataRoute } from 'next';
import { configuredSlug, fetchCatalog, storeOrigin } from '@/lib/catalog';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = storeOrigin();
  const entries: MetadataRoute.Sitemap = [
    { url: origin, changeFrequency: 'daily', priority: 1 },
    { url: `${origin}/search`, changeFrequency: 'daily', priority: 0.6 },
  ];

  try {
    const slug = configuredSlug();
    const catalog = await fetchCatalog(slug || undefined);
    const base = slug ? `${origin}/${catalog.store.slug}` : origin;
    if (slug) {
      entries.push({ url: base, changeFrequency: 'daily', priority: 0.9 });
    }
    for (const p of catalog.products || []) {
      entries.push({
        url: `${base}/p/${p.id}`,
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }
    for (const c of catalog.categories || []) {
      entries.push({
        url: `${base}/c/${c.id}`,
        changeFrequency: 'weekly',
        priority: 0.5,
      });
    }
  } catch {
    /* store offline — keep home entry */
  }

  return entries;
}
