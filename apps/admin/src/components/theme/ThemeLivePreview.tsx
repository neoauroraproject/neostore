'use client';

import type { CSSProperties } from 'react';
import { Badge, Button, CatalogIcon } from '@neostore/ui';
import { configToCssVars, deepMerge, getThemeDefinition, type ThemeViewport } from '@neostore/theme';

type PreviewCatalog = {
  store: {
    title: string;
    slug: string;
    description?: string | null;
    defaultCurrency?: string;
    theme?: { config?: Record<string, unknown>; cssVars?: Record<string, string> };
  };
  categories: { id: string; name: string; icon?: string | null }[];
  products: {
    id: string;
    name: string;
    type: string;
    priceUsd: number | string;
    featured?: boolean;
    imageUrl?: string | null;
    deliveryMode?: string;
  }[];
};

function asRec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const widths: Record<ThemeViewport, number | string> = {
  desktop: '100%',
  tablet: 768,
  mobile: 390,
};

export function ThemeLivePreview({
  catalog,
  config,
  viewport,
  route,
  activeContext,
  onSelectContext,
}: {
  catalog: PreviewCatalog | null;
  config: Record<string, unknown>;
  viewport: ThemeViewport;
  route: 'home' | 'product';
  activeContext?: string | null;
  onSelectContext?: (ctx: string) => void;
}) {
  if (!catalog) {
    return (
      <div style={{ padding: 40, color: 'var(--ns-muted)', textAlign: 'center' }}>Loading preview…</div>
    );
  }

  const definition = getThemeDefinition(catalog.store.theme ? undefined : 'neostore.theme.marketplace');
  const merged = deepMerge(definition.defaults, config);
  const vars = configToCssVars(merged);
  const style: CSSProperties = {
    ...Object.fromEntries(Object.entries(vars)),
    background: 'var(--ns-theme-bg, #f4f7f6)',
    color: 'var(--ns-theme-text, #0b0f14)',
    fontFamily: 'var(--ns-theme-font-body, system-ui)',
    minHeight: 520,
    borderRadius: 16,
    overflow: 'hidden',
    border: '1px solid var(--ns-border)',
  } as CSSProperties;

  if (vars['--ns-theme-accent']) (style as any)['--ns-accent'] = vars['--ns-theme-accent'];
  if (vars['--ns-theme-border']) (style as any)['--ns-border'] = vars['--ns-theme-border'];
  if (vars['--ns-theme-muted']) (style as any)['--ns-muted'] = vars['--ns-theme-muted'];
  if (vars['--ns-theme-surface']) (style as any)['--ns-surface-elevated'] = vars['--ns-theme-surface'];

  const hero = asRec(merged.hero);
  const header = asRec(merged.header);
  const homepage = asRec(merged.homepage);
  const footer = asRec(merged.footer);
  const brand = asRec(merged.brand);
  const productCfg = asRec(merged.product);
  const nav = Array.isArray(header.nav) ? (header.nav as { label: string; href: string }[]) : [];
  const products = catalog.products.slice(0, 6);
  const featured =
    String(homepage.featuredMode) === 'all' ? products : products.filter((p) => p.featured).length
      ? products.filter((p) => p.featured)
      : products;
  const focus = (ctx: string): CSSProperties =>
    activeContext === ctx
      ? { outline: '2px solid var(--ns-accent)', outlineOffset: 2, borderRadius: 12 }
      : {};

  const width = widths[viewport];
  const product = products[0];

  return (
    <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
      <div
        style={{
          width,
          maxWidth: '100%',
          transition: 'width 200ms ease',
          boxShadow: viewport === 'desktop' ? 'none' : '0 12px 40px rgba(11,15,20,0.12)',
        }}
      >
        <div style={style}>
          {/* Header */}
          <button
            type="button"
            onClick={() => onSelectContext?.('header')}
            style={{
              width: '100%',
              textAlign: 'left',
              border: 0,
              background: 'var(--ns-theme-surface, #fff)',
              borderBottom: '1px solid var(--ns-theme-border, #d7e0dd)',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              cursor: 'pointer',
              ...focus('header'),
            }}
          >
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={String(brand.logoUrl)} alt="" width={28} height={28} style={{ borderRadius: 8 }} />
            ) : (
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: 'var(--ns-theme-primary, #0b0f14)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                N
              </span>
            )}
            <strong style={{ fontFamily: 'var(--ns-theme-font-display, inherit)' }}>{catalog.store.title}</strong>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, fontSize: 12, fontWeight: 600, color: 'var(--ns-muted)' }}>
              {nav.slice(0, viewport === 'mobile' ? 1 : 4).map((n) => (
                <span key={n.label}>{n.label}</span>
              ))}
            </div>
          </button>

          {route === 'home' ? (
            <div style={{ padding: 16, display: 'grid', gap: 16 }}>
              {hero.enabled !== false ? (
                <button
                  type="button"
                  onClick={() => onSelectContext?.('hero')}
                  style={{
                    border: 0,
                    textAlign: 'left',
                    cursor: 'pointer',
                    borderRadius: 16,
                    padding: 20,
                    minHeight: 160,
                    color: '#fff',
                    background:
                      String(hero.style) === 'minimal'
                        ? 'var(--ns-theme-surface, #fff)'
                        : 'radial-gradient(120% 120% at 0% 0%, rgba(16,185,129,0.3) 0%, transparent 45%), linear-gradient(160deg, #0b0f14 0%, #064e3b 100%)',
                    ...(String(hero.style) === 'minimal'
                      ? { color: 'var(--ns-theme-text, #0b0f14)', border: '1px solid var(--ns-theme-border, #d7e0dd)' }
                      : {}),
                    ...focus('hero'),
                  }}
                >
                  <div style={{ fontFamily: 'var(--ns-theme-font-display, inherit)', fontSize: 26, fontWeight: 700 }}>
                    {String(hero.headline || catalog.store.title)}
                  </div>
                  <p style={{ margin: '8px 0 0', opacity: 0.8, fontSize: 13, maxWidth: 420 }}>
                    {String(hero.subhead || catalog.store.description || 'Premium digital marketplace')}
                  </p>
                  <div style={{ marginTop: 12 }}>
                    <Button size="sm">{String(hero.ctaLabel || 'Browse catalog')}</Button>
                  </div>
                </button>
              ) : null}

              {homepage.showCategories !== false && catalog.categories.length ? (
                <button
                  type="button"
                  onClick={() => onSelectContext?.('categories')}
                  style={{
                    border: 0,
                    background: 'transparent',
                    display: 'flex',
                    gap: 8,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    padding: 4,
                    ...focus('categories'),
                  }}
                >
                  {catalog.categories.slice(0, 6).map((c) => (
                    <span
                      key={c.id}
                      style={{
                        flexShrink: 0,
                        padding: '8px 12px',
                        borderRadius: 999,
                        border: '1px solid var(--ns-theme-border, #d7e0dd)',
                        background: 'var(--ns-theme-surface, #fff)',
                        fontSize: 12,
                        fontWeight: 600,
                        display: 'inline-flex',
                        gap: 6,
                        alignItems: 'center',
                      }}
                    >
                      <CatalogIcon name={c.icon || 'box'} size={14} />
                      {c.name}
                    </span>
                  ))}
                </button>
              ) : null}

              {homepage.showFeatured !== false ? (
                <button
                  type="button"
                  onClick={() => onSelectContext?.('products')}
                  style={{
                    border: 0,
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: 4,
                    ...focus('products'),
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 10 }}>Featured</div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: viewport === 'mobile' ? '1fr 1fr' : 'repeat(3, 1fr)',
                      gap: 10,
                    }}
                  >
                    {featured.slice(0, viewport === 'mobile' ? 2 : 6).map((p) => (
                      <div
                        key={p.id}
                        style={{
                          borderRadius: 12,
                          border: productCfg.cardStyle === 'bordered' ? '1px solid var(--ns-theme-border, #d7e0dd)' : '0',
                          background: 'var(--ns-theme-surface, #fff)',
                          boxShadow: productCfg.cardStyle === 'elevated' ? '0 4px 16px rgba(11,15,20,0.06)' : 'none',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            height: 72,
                            background: 'linear-gradient(145deg, #e8efed, #d1fae5)',
                            backgroundImage: p.imageUrl ? `url(${p.imageUrl})` : undefined,
                            backgroundSize: 'cover',
                          }}
                        />
                        <div style={{ padding: 10 }}>
                          <div style={{ fontSize: 12, fontWeight: 700 }}>{p.name}</div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11 }}>
                            {productCfg.showTypeBadge !== false ? <Badge>{p.type}</Badge> : <span />}
                            <span>${p.priceUsd}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {!featured.length ? (
                      <div style={{ gridColumn: '1 / -1', color: 'var(--ns-muted)', fontSize: 13 }}>No products yet</div>
                    ) : null}
                  </div>
                </button>
              ) : null}

              {footer.enabled !== false ? (
                <button
                  type="button"
                  onClick={() => onSelectContext?.('footer')}
                  style={{
                    border: 0,
                    borderTop: '1px solid var(--ns-theme-border, #d7e0dd)',
                    background: 'transparent',
                    textAlign: 'left',
                    padding: '16px 4px',
                    cursor: 'pointer',
                    color: 'var(--ns-muted)',
                    fontSize: 12,
                    ...focus('footer'),
                  }}
                >
                  <strong style={{ color: 'inherit' }}>{catalog.store.title}</strong>
                  <div>{String(footer.text || brand.tagline || 'Storefront footer')}</div>
                </button>
              ) : null}
            </div>
          ) : (
            <div style={{ padding: 16 }}>
              <button
                type="button"
                onClick={() => onSelectContext?.('product')}
                style={{
                  border: 0,
                  background: 'var(--ns-theme-surface, #fff)',
                  borderRadius: 16,
                  padding: 16,
                  width: '100%',
                  textAlign: 'left',
                  cursor: 'pointer',
                  ...focus('product'),
                }}
              >
                {product ? (
                  <>
                    <div
                      style={{
                        height: 180,
                        borderRadius: 12,
                        background: 'linear-gradient(145deg, #e8efed, #d1fae5)',
                        backgroundImage: product.imageUrl ? `url(${product.imageUrl})` : undefined,
                        backgroundSize: 'cover',
                        marginBottom: 14,
                      }}
                    />
                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      {productCfg.showTypeBadge !== false ? <Badge>{product.type}</Badge> : null}
                      {productCfg.showDeliveryBadge !== false && product.deliveryMode ? (
                        <Badge tone="accent">{product.deliveryMode}</Badge>
                      ) : null}
                    </div>
                    <h3 style={{ margin: 0, fontFamily: 'var(--ns-theme-font-display, inherit)', fontSize: 22 }}>
                      {product.name}
                    </h3>
                    <p style={{ margin: '8px 0 0', color: 'var(--ns-muted)' }}>${product.priceUsd}</p>
                    <div style={{ marginTop: 14 }}>
                      <Button>Buy now</Button>
                    </div>
                  </>
                ) : (
                  <p style={{ color: 'var(--ns-muted)' }}>Add a product to preview detail layout.</p>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
