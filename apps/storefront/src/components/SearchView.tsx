'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, EmptyState, Input, PageHeader, Skeleton } from '@neostore/ui';
import { ProductCard } from './ProductCard';
import { ShopChrome } from './ShopChrome';
import { getApiBase, type PublicCatalog, type PublicProduct } from '../lib/catalog';

export function SearchView({
  catalog,
  isPrimary = true,
  initialQuery = '',
  categoryId,
}: {
  catalog: PublicCatalog;
  isPrimary?: boolean;
  initialQuery?: string;
  categoryId?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [remote, setRemote] = useState<PublicProduct[] | null>(null);
  const [loading, setLoading] = useState(false);
  const store = catalog.store;
  const base = isPrimary ? '' : `/${store.slug}`;

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const query = debounced.trim();
    if (!query || query.length < 2) {
      setRemote(null);
      return;
    }
    const workspaceId = (store as { workspaceId?: string }).workspaceId;
    if (!workspaceId) {
      setRemote(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(
      `${getApiBase()}/public/search/products?q=${encodeURIComponent(query)}&workspaceId=${encodeURIComponent(workspaceId)}`,
    )
      .then((r) => r.json())
      .then((rows) => {
        if (cancelled) return;
        const ids = new Set((Array.isArray(rows) ? rows : []).map((r: { id: string }) => r.id));
        setRemote(catalog.products.filter((p) => ids.has(p.id)));
      })
      .catch(() => {
        if (!cancelled) setRemote(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, catalog.products, store]);

  const filtered = useMemo(() => {
    const query = debounced.trim().toLowerCase();
    const pool = remote ?? catalog.products;
    return pool.filter((p) => {
      if (categoryId && categoryId !== 'all' && p.categoryId !== categoryId && p.category?.id !== categoryId) {
        return false;
      }
      if (!query) return true;
      if (remote) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        (p.description || '').toLowerCase().includes(query) ||
        (p.type || '').toLowerCase().includes(query)
      );
    });
  }, [catalog.products, remote, debounced, categoryId]);

  const categoryName =
    categoryId && categoryId !== 'all'
      ? catalog.categories.find((c) => c.id === categoryId)?.name || 'Category'
      : null;

  return (
    <ShopChrome storeTitle={store.title} storeSlug={isPrimary ? '' : store.slug}>
      <div className="ns-container" style={{ paddingTop: 28 }}>
        <PageHeader
          eyebrow={categoryName ? 'Category' : 'Search'}
          title={categoryName || 'Find products'}
          description="Search by name or description."
        />
        <div style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 240px' }}>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search catalog…"
              aria-label="Search"
            />
          </div>
          <Link href={`${base}/c/all`}>
            <Button variant="secondary">All categories</Button>
          </Link>
        </div>
        {catalog.categories.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
            <Link href={`${base}/c/all`}>
              <Button size="sm" variant={!categoryId || categoryId === 'all' ? 'primary' : 'secondary'}>
                All
              </Button>
            </Link>
            {catalog.categories.map((c) => (
              <Link key={c.id} href={`${base}/c/${c.id}`}>
                <Button size="sm" variant={categoryId === c.id ? 'primary' : 'secondary'}>
                  {c.name}
                </Button>
              </Link>
            ))}
          </div>
        ) : null}
        {loading ? <Skeleton height={80} /> : null}
        {!loading && filtered.length === 0 ? (
          <EmptyState title="No matches" description="Try a different search term." />
        ) : null}
        <div className="ns-product-grid">
          {filtered.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              href={`${base}/p/${p.id}`}
              currency={store.defaultCurrency}
            />
          ))}
        </div>
      </div>
    </ShopChrome>
  );
}
