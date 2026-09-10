'use client';

import Link from 'next/link';
import { formatMoney, type PublicCatalog, type PublicProduct } from '@/lib/catalog';
import { haptic, miniAppPath } from '@/lib/telegram-webapp';

export function MiniProductCard({
  slug,
  product,
  currency,
}: {
  slug: string;
  product: PublicProduct;
  currency?: string;
}) {
  const href = miniAppPath(slug, `/p/${product.id}`);
  return (
    <Link href={href} className="tma-card" onClick={() => haptic('select')}>
      <div
        style={{
          aspectRatio: '1 / 1',
          background: product.imageUrl
            ? `center/cover no-repeat url(${product.imageUrl})`
            : 'linear-gradient(145deg, color-mix(in srgb, var(--tma-accent) 24%, transparent), color-mix(in srgb, var(--tma-cta) 18%, transparent))',
        }}
      />
      <div style={{ padding: 12, display: 'grid', gap: 4 }}>
        <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>{product.name}</div>
        <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--tma-accent)' }}>
          {formatMoney(product, currency || 'USD')}
        </div>
      </div>
    </Link>
  );
}

export function MiniShopHome({ catalog }: { catalog: PublicCatalog }) {
  const slug = catalog.store.slug;
  const featured = catalog.products.filter((p) => p.featured);
  const grid = featured.length ? featured : catalog.products;
  const cats = catalog.categories || [];

  return (
    <div>
      <p className="tma-muted" style={{ marginTop: 0, marginBottom: 16 }}>
        {catalog.store.description || 'Same catalog as the website — buy instantly inside Telegram.'}
      </p>

      {cats.length ? (
        <div className="tma-chip-row">
          <Link href={miniAppPath(slug, '/browse')} className="tma-chip is-active" onClick={() => haptic('select')}>
            All
          </Link>
          {cats.map((c) => (
            <Link
              key={c.id}
              href={miniAppPath(slug, `/browse?c=${c.id}`)}
              className="tma-chip"
              onClick={() => haptic('select')}
            >
              {c.name}
            </Link>
          ))}
        </div>
      ) : null}

      <h1 className="tma-section-title">{featured.length ? 'Featured' : 'Products'}</h1>
      {!grid.length ? (
        <p className="tma-muted">No products yet. Check back soon.</p>
      ) : (
        <div className="tma-grid">
          {grid.map((p) => (
            <MiniProductCard key={p.id} slug={slug} product={p} currency={catalog.store.defaultCurrency} />
          ))}
        </div>
      )}
    </div>
  );
}

export function MiniBrowse({
  catalog,
  categoryId,
}: {
  catalog: PublicCatalog;
  categoryId?: string | null;
}) {
  const slug = catalog.store.slug;
  const cats = catalog.categories || [];
  const products = categoryId
    ? catalog.products.filter((p) => p.categoryId === categoryId || p.category?.id === categoryId)
    : catalog.products;

  return (
    <div>
      <h1 className="tma-section-title">Browse</h1>
      <div className="tma-chip-row">
        <Link
          href={miniAppPath(slug, '/browse')}
          className={`tma-chip${!categoryId ? ' is-active' : ''}`}
          onClick={() => haptic('select')}
        >
          All
        </Link>
        {cats.map((c) => (
          <Link
            key={c.id}
            href={miniAppPath(slug, `/browse?c=${c.id}`)}
            className={`tma-chip${categoryId === c.id ? ' is-active' : ''}`}
            onClick={() => haptic('select')}
          >
            {c.name}
          </Link>
        ))}
      </div>
      {!products.length ? (
        <p className="tma-muted">Nothing in this category.</p>
      ) : (
        <div className="tma-grid">
          {products.map((p) => (
            <MiniProductCard key={p.id} slug={slug} product={p} currency={catalog.store.defaultCurrency} />
          ))}
        </div>
      )}
    </div>
  );
}
