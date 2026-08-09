import {
  deepMerge,
  getThemeDefinition,
  resolveThemeConfig,
  type ResolvedTheme,
} from '@neostore/theme';

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export function legacyHomepageToTheme(homepage: Record<string, unknown>): Record<string, unknown> {
  const hero = asRecord(homepage.hero);
  const topMenu = Array.isArray(homepage.topMenu) ? homepage.topMenu : undefined;
  const trust = Array.isArray(homepage.trustBullets)
    ? (homepage.trustBullets as string[]).map((t) => ({ text: String(t) }))
    : undefined;
  return {
    hero: {
      enabled: true,
      headline: hero.headline || '',
      subhead: hero.subhead || '',
      ctaLabel: hero.ctaLabel || 'Browse catalog',
      ctaHref: hero.ctaHref || '/search',
    },
    header: {
      showSearch: homepage.showSearch !== false,
      nav: topMenu?.map((m: any) => ({ label: m.label, href: m.href })) || undefined,
    },
    homepage: {
      showCategories: homepage.showCategoryRow !== false,
      showFeatured: true,
      featuredMode: homepage.featuredMode || 'featured',
      trustBullets: trust,
    },
  };
}

export function resolveStoreTheme(
  store: {
    themeId?: string | null;
    themeConfig?: unknown;
    themeDraft?: unknown;
    homepageConfig?: unknown;
    branding?: unknown;
  },
  mode: 'published' | 'draft' = 'published',
): ResolvedTheme {
  const definition = getThemeDefinition(store.themeId);
  let published = asRecord(store.themeConfig);
  const draft = asRecord(store.themeDraft);
  const homepage = asRecord(store.homepageConfig);

  if (!Object.keys(published).length && Object.keys(homepage).length) {
    published = legacyHomepageToTheme(homepage);
  }

  const branding = asRecord(store.branding);
  if (branding.theme === 'crypto-dark' && !published.colors) {
    published = deepMerge(published, {
      colors: {
        primary: '#0b0f14',
        accent: '#2dd4bf',
        background: '#0b0f14',
        surface: '#141b22',
        text: '#f3f7f5',
        muted: '#9aa7b0',
        border: '#24303a',
      },
    });
  }

  return resolveThemeConfig(definition, published, draft, mode);
}
