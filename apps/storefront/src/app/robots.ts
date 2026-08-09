import type { MetadataRoute } from 'next';
import { storeOrigin } from '@/lib/catalog';

export default function robots(): MetadataRoute.Robots {
  const origin = storeOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/portal/', '/checkout', '/seller/', '/api/'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
