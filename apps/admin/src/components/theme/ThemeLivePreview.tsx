'use client';

import type { CSSProperties } from 'react';
import { useMemo } from 'react';
import { Badge, Button, CatalogIcon } from '@neostore/ui';
import { configToCssVars, deepMerge, getThemeDefinition, type ThemeViewport } from '@neostore/theme';

type PreviewCatalog = {
  store: {
    title: string;
    slug: string;
    description?: string | null;
    defaultCurrency?: string;
    themeId?: string;
    theme?: { id?: string; config?: Record<string, unknown>; cssVars?: Record<string, string> };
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
  themeId,
  viewport,
  route,
  activeContext,
  onSelectContext,
}: {
  catalog: PreviewCatalog | null;
  config: Record<string, unknown>;
  themeId?: string | null;
  viewport: ThemeViewport;
  route: 'home' | 'product';
  activeContext?: string | null;
  onSelectContext?: (ctx: string) => void;
}) {
  const definition = useMemo(
    () =>
      getThemeDefinition(
        themeId || catalog?.store?.themeId || catalog?.store?.theme?.id || 'neostore.theme.marketplace',
      ),
    [themeId, catalog?.store?.themeId, catalog?.store?.theme?.id],
  );

  const merged = useMemo(() => deepMerge(definition.defaults, config || {}), [definition, config]);
  const vars = useMemo(() => configToCssVars(merged), [merged]);

  if (!catalog) {
    return (
      <div style={{ padding: 40, color: 'var(--ns-muted)', textAlign: 'center' }}>Loading preview…</div>
    );
  }

  const style: CSSProperties = {
    ...Object.fromEntries(Object.entries(vars)),
    // Bridge theme tokens → shell token names used inside the mock
    ['--ns-accent' as string]: vars['--ns-theme-accent'] || '#10b981',
    ['--ns-border' as string]: vars['--ns-theme-border'] || '#d7e0dd',
    ['--ns-muted' as string]: vars['--ns-theme-muted'] || '#64748b',
    ['--ns-surface-elevated' as string]: vars['--ns-theme-surface'] || '#fff',
    background: vars['--ns-theme-bg'] || '#f4f7f6',
    color: vars['--ns-theme-text'] || '#0b0f14',
    fontFamily: vars['--ns-theme-font-body'] || 'system-ui',
    minHeight: 520,
    borderRadius: 16,
    overflow: 'hidden',
    border: `1px solid ${vars['--ns-theme-border'] || '#d7e0dd'}`,
    transition: 'background 160ms ease, color 160ms ease, border-color 160ms ease',
  };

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
      ? { outline: '2px solid var(--ns-theme-accent, var(--ns-accent))', outlineOffset: 2, borderRadius: 12 }
      : {};

  const width = widths[viewport];
  const product = products[0];
  const primary = vars['--ns-theme-primary'] || '#0b0f14';
  const accent = vars['--ns-theme-accent'] || '#10b981';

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
        <div style={style} data-live-preview="1">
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
              color: 'inherit',
              ...focus('header'),
            }}
          >
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={String(brand.logoUrl)}
                alt=""
                width={28}
                height={28}
                style={{ borderRadius: 8, objectFit: 'cover' }}
              />
            ) : (
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: primary,
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {(catalog.store.title || 'N').slice(0, 1).toUpperCase()}
              </span>
            )}
            <div>
              <strong style={{ fontFamily: 'var(--ns-theme-font-display, inherit)', display: 'block' }}>
                {catalog.store.title}
              </strong>
              {brand.tagline ? (
                <span style={{ fontSize: 11, color: 'var(--ns-theme-muted, #64748b)' }}>{String(brand.tagline)}</span>
              ) : null}
            </div>
            <div
              style={{
                marginLeft: 'auto',
                display: 'flex',
                gap: 10,
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--ns-theme-muted, #64748b)',
              }}
            >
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
                    color: String(hero.style) === 'minimal' ? 'var(--ns-theme-text, #0b0f14)' : '#fff',
                    background:
                      String(hero.style) === 'minimal'
                        ? 'var(--ns-theme-surface, #fff)'
                        : `radial-gradient(120% 120% at 0% 0%, ${accent}55 0%, transparent 45%), linear-gradient(160deg, ${primary} 0%, ${accent} 100%)`,
                    ...(String(hero.style) === 'minimal'
                      ? { border: '1px solid var(--ns-theme-border, #d7e0dd)' }
                      : {}),
                    ...focus('hero'),
                  }}
                >
                  <div style={{ fontFamily: 'var(--ns-theme-font-display, inherit)', fontSize: 26, fontWeight: 700 }}>
                    {String(hero.headline || catalog.store.title)}
                  </div>
                  <p style={{ margin: '8px 0 0', opacity: 0.85, fontSize: 13, maxWidth: 420 }}>
                    {String(hero.subhead || catalog.store.description || 'Premium digital marketplace')}
                  </p>
                  <div style={{ marginTop: 12 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: String(hero.style) === 'minimal' ? accent : 'rgba(255,255,255,0.18)',
                        color: String(hero.style) === 'minimal' ? '#fff' : '#fff',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {String(hero.ctaLabel || 'Browse catalog')}
                    </span>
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
                        color: 'inherit',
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
                    display: 'grid',
                    gridTemplateColumns: viewport === 'mobile' ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 10,
                    cursor: 'pointer',
                    padding: 4,
                    ...focus('products'),
                  }}
                >
                  {featured.slice(0, 3).map((p) => (
                    <div
                      key={p.id}
                      style={{
                        borderRadius: 14,
                        border: '1px solid var(--ns-theme-border, #d7e0dd)',
                        background: 'var(--ns-theme-surface, #fff)',
                        padding: 12,
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{p.name}</div>
                      <div style={{ marginTop: 6, fontSize: 12, color: accent, fontWeight: 700 }}>
                        ${Number(p.priceUsd).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </button>
              ) : null}
            </div>
          ) : (
            <div style={{ padding: 16 }}>
              <button
                type="button"
                onClick={() => onSelectContext?.('product')}
                style={{
                  width: '100%',
                  border: 0,
                  background: 'var(--ns-theme-surface, #fff)',
                  borderRadius: 16,
                  padding: 16,
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderStyle: 'solid',
                  borderWidth: 1,
                  borderColor: 'var(--ns-theme-border, #d7e0dd)',
                  ...focus('product'),
                }}
              >
                <Badge>{productCfg.showType !== false ? product?.type || 'digital' : 'product'}</Badge>
                <div style={{ marginTop: 10, fontSize: 22, fontWeight: 700, fontFamily: 'var(--ns-theme-font-display)' }}>
                  {product?.name || 'Sample product'}
                </div>
                <div style={{ marginTop: 8, color: accent, fontWeight: 700 }}>
                  ${Number(product?.priceUsd || 0).toFixed(2)}
                </div>
                <div style={{ marginTop: 14 }}>
                  <Button size="sm" style={{ background: accent, borderColor: accent }}>
                    Buy now
                  </Button>
                </div>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onSelectContext?.('footer')}
            style={{
              width: '100%',
              border: 0,
              borderTop: '1px solid var(--ns-theme-border, #d7e0dd)',
              background: 'var(--ns-theme-surface, #fff)',
              padding: 14,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'var(--ns-theme-muted, #64748b)',
              fontSize: 12,
              ...focus('footer'),
            }}
          >
            {String(footer.text || brand.tagline || `© ${catalog.store.title}`)}
          </button>
        </div>
      </div>
    </div>
  );
}
