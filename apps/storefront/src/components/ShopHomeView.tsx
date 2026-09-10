'use client';

import Link from 'next/link';
import { Badge, Button, CatalogIcon, EmptyState, Icon } from '@neostore/ui';
import { ProductCard } from './ProductCard';
import { ShopChrome } from './ShopChrome';
import { TelegramWebRedirect } from './TelegramWebRedirect';
import { formatMoney, type PublicCatalog, type PublicProduct } from '../lib/catalog';
import { asRec, themeRootStyle, type ThemePayload } from '../theme/apply';

function productHref(storeSlug: string, productId: string, isPrimary: boolean) {
  return isPrimary ? `/p/${productId}` : `/${storeSlug}/p/${productId}`;
}

function categoryHref(storeSlug: string, categoryId: string, isPrimary: boolean) {
  return isPrimary ? `/c/${categoryId}` : `/${storeSlug}/c/${categoryId}`;
}

function searchHref(storeSlug: string, isPrimary: boolean) {
  return isPrimary ? '/search' : `/${storeSlug}/search`;
}

function pickFeatured(products: PublicProduct[], mode: string) {
  if (mode === 'all') return products;
  const featured = products.filter((p) => p.featured);
  return featured.length ? featured : products;
}

export function ShopHomeView({
  catalog,
  isPrimary = true,
}: {
  catalog: PublicCatalog;
  isPrimary?: boolean;
}) {
  const { store, categories, products } = catalog;
  const theme = (store as { theme?: ThemePayload }).theme;
  const cfg = theme?.config || {};
  const hero = asRec(cfg.hero);
  const header = asRec(cfg.header);
  const homepage = asRec(cfg.homepage);
  const footer = asRec(cfg.footer);
  const brand = asRec(cfg.brand);
  const productCfg = asRec(cfg.product);

  // Legacy fallback
  const legacy = asRec(store.homepageConfig);
  const legacyHero = asRec(legacy.hero);

  const showHero = hero.enabled !== false;
  const showCats = homepage.showCategories !== false && legacy.showCategoryRow !== false;
  const showFeatured = homepage.showFeatured !== false;
  const featuredMode = String(homepage.featuredMode || legacy.featuredMode || 'featured');
  const trustItems = Array.isArray(homepage.trustBullets)
    ? (homepage.trustBullets as { text?: string }[]).map((b) => b.text || '').filter(Boolean)
    : Array.isArray(legacy.trustBullets)
      ? (legacy.trustBullets as string[])
      : [];

  const nav =
    Array.isArray(header.nav) && header.nav.length
      ? (header.nav as { label: string; href: string }[]).map((n, i) => ({
          id: `n-${i}`,
          label: n.label,
          href: n.href,
          visible: true,
        }))
      : Array.isArray(legacy.topMenu)
        ? (legacy.topMenu as { id?: string; label: string; href: string; visible?: boolean }[])
        : [];

  const grid = showFeatured ? pickFeatured(products, featuredMode) : [];
  const headline =
    String(hero.headline || legacyHero.headline || '').trim() || store.title;
  const subhead =
    String(hero.subhead || legacyHero.subhead || '').trim() ||
    store.description ||
    'Digital goods with instant codes or timed manual delivery.';
  const ctaLabel = String(hero.ctaLabel || legacyHero.ctaLabel || 'Browse catalog');
  const ctaHrefRaw = String(hero.ctaHref || legacyHero.ctaHref || '/search');
  const ctaHref =
    ctaHrefRaw.startsWith('/') && !isPrimary && !ctaHrefRaw.startsWith(`/${store.slug}`)
      ? `/${store.slug}${ctaHrefRaw}`
      : isPrimary
        ? ctaHrefRaw
        : ctaHrefRaw.startsWith('/')
          ? ctaHrefRaw
          : searchHref(store.slug, isPrimary);

  const heroStyle = String(hero.style || 'ink_gradient');
  const heroImage = String(hero.imageUrl || '');
  const logoUrl = String(brand.logoUrl || (store.branding as any)?.logoUrl || '');

  const heroBackground =
    heroStyle === 'minimal'
      ? 'var(--ns-theme-surface, var(--ns-surface-elevated))'
      : heroStyle === 'image' && heroImage
        ? `linear-gradient(180deg, rgba(11,15,20,0.55), rgba(11,15,20,0.72)), url(${heroImage}) center/cover`
        : 'radial-gradient(120% 120% at 0% 0%, rgba(16,185,129,0.28) 0%, transparent 45%), linear-gradient(160deg, #0b0f14 0%, #1c2430 55%, #064e3b 100%)';

  const heroColor = heroStyle === 'minimal' ? 'var(--ns-theme-text, var(--ns-ink))' : '#fff';
  const heroMuted = heroStyle === 'minimal' ? 'var(--ns-theme-muted, var(--ns-muted))' : 'rgba(255,255,255,0.72)';

  return (
    <div style={themeRootStyle(theme)}>
      <TelegramWebRedirect slug={store.slug} />
      <ShopChrome
        storeTitle={store.title}
        storeSlug={isPrimary ? '' : store.slug}
        topMenu={nav}
        logoUrl={logoUrl || undefined}
        showSearch={header.showSearch !== false && legacy.showSearch !== false}
      >
        {showHero ? (
          <section className="ns-container ns-reveal" style={{ paddingTop: 20, display: 'grid', gap: 18 }}>
            <div
              style={{
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 'var(--ns-radius-xl)',
                background: heroBackground,
                color: heroColor,
                padding: 'clamp(24px, 4vw, 40px)',
                minHeight: 220,
                display: 'grid',
                alignContent: 'end',
                gap: 12,
              }}
              className="ns-glow-line"
            >
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'var(--ns-theme-font-display, var(--ns-font-display))',
                  fontSize: 'clamp(1.85rem, 5vw, 3rem)',
                  letterSpacing: '-0.04em',
                  lineHeight: 1.05,
                  maxWidth: 640,
                  fontWeight: 700,
                }}
              >
                {headline}
              </h1>
              <p style={{ margin: 0, maxWidth: 520, color: heroMuted, fontSize: 15 }}>{subhead}</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
                <Link href={ctaHref}>
                  <Button
                    size="lg"
                    style={
                      heroStyle === 'minimal'
                        ? undefined
                        : { background: '#fff', color: 'var(--ns-ink)' }
                    }
                  >
                    {ctaLabel}
                  </Button>
                </Link>
              </div>
            </div>

            {trustItems.length ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {trustItems.map((t) => (
                  <Badge key={t} tone="accent" style={{ padding: '8px 12px' }}>
                    <Icon name="shield" size={14} /> {t}
                  </Badge>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {showCats && categories.length > 0 ? (
          <section className="ns-container" style={{ paddingTop: 28 }}>
            <div
              style={{
                display: 'flex',
                gap: 10,
                overflowX: 'auto',
                paddingBottom: 4,
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {categories.map((c) => (
                <Link
                  key={c.id}
                  href={categoryHref(store.slug, c.id, isPrimary)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexShrink: 0,
                    padding: '10px 14px',
                    borderRadius: 999,
                    border: '1px solid var(--ns-border)',
                    background: 'var(--ns-surface-elevated)',
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  <CatalogIcon name={c.icon || 'box'} size={18} />
                  {c.name}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {showFeatured ? (
          <section className="ns-container" style={{ paddingTop: 32, paddingBottom: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 12, marginBottom: 16 }}>
              <div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--ns-muted)',
                  }}
                >
                  Catalog
                </p>
                <h2
                  style={{
                    margin: '4px 0 0',
                    fontFamily: 'var(--ns-font-display)',
                    fontSize: 24,
                    letterSpacing: '-0.03em',
                  }}
                >
                  {featuredMode === 'all' ? 'All products' : 'Featured'}
                </h2>
              </div>
              <Link href={searchHref(store.slug, isPrimary)}>
                <Button variant="secondary" size="sm">
                  View all
                </Button>
              </Link>
            </div>

            {products.length === 0 ? (
              <EmptyState icon="bag" title="No products yet" description="This shop has an empty catalog." />
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                  gap: 12,
                }}
              >
                {grid.map((p, i) => (
                  <div key={p.id} className="ns-fade-up" style={{ animationDelay: `${i * 30}ms` }}>
                    <ProductCard
                      product={p}
                      currency={store.defaultCurrency}
                      href={productHref(store.slug, p.id, isPrimary)}
                      showType={productCfg.showTypeBadge !== false}
                      cardStyle={String(productCfg.cardStyle || 'elevated')}
                    />
                  </div>
                ))}
              </div>
            )}

            {grid[0] ? (
              <p style={{ marginTop: 24, color: 'var(--ns-muted)', fontSize: 13 }}>
                From {formatMoney(grid[0], store.defaultCurrency)} · {products.length} listed
              </p>
            ) : null}

            {homepage.footerNote ? (
              <p style={{ marginTop: 20, color: 'var(--ns-muted)', fontSize: 14, whiteSpace: 'pre-wrap' }}>
                {String(homepage.footerNote)}
              </p>
            ) : null}
          </section>
        ) : null}

        {footer.enabled !== false ? (
          <footer
            className="ns-container"
            style={{
              padding: '28px 0 40px',
              borderTop: '1px solid var(--ns-border)',
              color: 'var(--ns-muted)',
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ color: 'var(--ns-ink)' }}>{store.title}</strong>
                <p style={{ margin: '6px 0 0' }}>{String(footer.text || brand.tagline || '')}</p>
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                {(Array.isArray(footer.links) ? (footer.links as { label: string; href: string }[]) : []).map((l) => (
                  <Link key={`${l.label}-${l.href}`} href={l.href} style={{ color: 'var(--ns-accent)', fontWeight: 600 }}>
                    {l.label}
                  </Link>
                ))}
                {(store as { poweredByNeoStore?: boolean }).poweredByNeoStore !== false ? (
                  <span style={{ opacity: 0.75 }}>Powered by NeoStore</span>
                ) : null}
              </div>
            </div>
          </footer>
        ) : null}
      </ShopChrome>
    </div>
  );
}
