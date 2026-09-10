'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getWebApp } from '@/lib/telegram-webapp';

/**
 * When Telegram opens the normal web store, send buyers to /tma/[slug].
 * Same catalog API; app chrome only.
 */
export function TelegramWebRedirect({ slug }: { slug: string }) {
  const router = useRouter();
  const pathname = usePathname() || '';

  useEffect(() => {
    if (!slug || pathname.startsWith('/tma/')) return;
    const wa = getWebApp();
    const params = new URLSearchParams(window.location.search);
    const force = params.get('tg') === '1' || Boolean(wa?.initData);
    if (!force) return;

    if (pathname.includes('/p/')) {
      const id = pathname.split('/p/')[1]?.split(/[/?#]/)[0];
      if (id) {
        router.replace(`/tma/${slug}/p/${id}`);
        return;
      }
    }
    if (pathname.includes('/checkout')) {
      const product = params.get('product');
      router.replace(
        product
          ? `/tma/${slug}/checkout?product=${encodeURIComponent(product)}`
          : `/tma/${slug}`,
      );
      return;
    }
    router.replace(`/tma/${slug}`);
  }, [pathname, router, slug]);

  return null;
}
