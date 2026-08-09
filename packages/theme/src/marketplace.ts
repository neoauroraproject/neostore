import { defineTheme, setByPath, type ThemeSettingField } from './types';

const groups = [
  { id: 'brand', label: 'Brand', description: 'Logo and favicon' },
  { id: 'colors', label: 'Colors', description: 'Ink + Emerald marketplace palette' },
  { id: 'typography', label: 'Typography' },
  { id: 'layout', label: 'Layout' },
  { id: 'header', label: 'Header & navigation' },
  { id: 'hero', label: 'Hero' },
  { id: 'homepage', label: 'Homepage sections' },
  { id: 'product', label: 'Product cards' },
  { id: 'footer', label: 'Footer' },
];

const schema: ThemeSettingField[] = [
  // Brand
  {
    key: 'brand.logoUrl',
    type: 'image',
    label: 'Logo',
    description: 'Store logo displayed in the header',
    group: 'brand',
    context: 'header',
    default: '',
  },
  {
    key: 'brand.faviconUrl',
    type: 'image',
    label: 'Favicon',
    group: 'brand',
    context: 'global',
    default: '',
  },
  {
    key: 'brand.tagline',
    type: 'text',
    label: 'Tagline',
    group: 'brand',
    context: 'header',
    default: '',
    validation: { maxLength: 120 },
  },

  // Colors — Ink + Emerald
  {
    key: 'colors.primary',
    type: 'color',
    label: 'Primary (Ink)',
    group: 'colors',
    context: 'global',
    default: '#0b0f14',
  },
  {
    key: 'colors.accent',
    type: 'color',
    label: 'Accent (Emerald)',
    group: 'colors',
    context: 'global',
    default: '#10b981',
  },
  {
    key: 'colors.background',
    type: 'color',
    label: 'Background',
    group: 'colors',
    context: 'global',
    default: '#f4f7f6',
  },
  {
    key: 'colors.surface',
    type: 'color',
    label: 'Surface',
    group: 'colors',
    context: 'global',
    default: '#ffffff',
  },
  {
    key: 'colors.text',
    type: 'color',
    label: 'Text',
    group: 'colors',
    context: 'global',
    default: '#0b0f14',
  },
  {
    key: 'colors.muted',
    type: 'color',
    label: 'Muted text',
    group: 'colors',
    context: 'global',
    default: '#5b6b73',
  },
  {
    key: 'colors.border',
    type: 'color',
    label: 'Border',
    group: 'colors',
    context: 'global',
    default: '#d7e0dd',
  },

  // Typography
  {
    key: 'typography.headingFont',
    type: 'select',
    label: 'Heading font',
    group: 'typography',
    context: 'global',
    default: '"Syne", system-ui, sans-serif',
    options: [
      { value: '"Syne", system-ui, sans-serif', label: 'Syne (Display)' },
      { value: '"Plus Jakarta Sans", system-ui, sans-serif', label: 'Plus Jakarta Sans' },
      { value: 'Georgia, "Times New Roman", serif', label: 'Georgia' },
    ],
  },
  {
    key: 'typography.bodyFont',
    type: 'select',
    label: 'Body font',
    group: 'typography',
    context: 'global',
    default: '"Plus Jakarta Sans", system-ui, sans-serif',
    options: [
      { value: '"Plus Jakarta Sans", system-ui, sans-serif', label: 'Plus Jakarta Sans' },
      { value: '"Syne", system-ui, sans-serif', label: 'Syne' },
      { value: 'system-ui, sans-serif', label: 'System UI' },
    ],
  },
  {
    key: 'typography.baseSize',
    type: 'number',
    label: 'Base font size (px)',
    group: 'typography',
    context: 'global',
    default: 16,
    validation: { min: 12, max: 20 },
  },

  // Layout
  {
    key: 'layout.contentMaxWidth',
    type: 'number',
    label: 'Content max width (px)',
    group: 'layout',
    context: 'global',
    default: 1120,
    validation: { min: 720, max: 1440 },
  },
  {
    key: 'layout.density',
    type: 'select',
    label: 'Density',
    group: 'layout',
    context: 'global',
    default: 'comfortable',
    options: [
      { value: 'compact', label: 'Compact' },
      { value: 'comfortable', label: 'Comfortable' },
      { value: 'spacious', label: 'Spacious' },
    ],
  },
  {
    key: 'layout.stickyHeader',
    type: 'boolean',
    label: 'Sticky header',
    group: 'layout',
    context: 'header',
    default: true,
  },

  // Header / Nav
  {
    key: 'header.showSearch',
    type: 'boolean',
    label: 'Show search in header',
    group: 'header',
    context: 'header',
    default: true,
  },
  {
    key: 'header.nav',
    type: 'repeater',
    label: 'Navigation links',
    description: 'Primary header links',
    group: 'header',
    context: 'header',
    default: [
      { label: 'All products', href: '/search' },
      { label: 'Categories', href: '/c/all' },
    ],
    itemFields: [
      { key: 'label', type: 'text', label: 'Label', default: '', validation: { required: true, maxLength: 40 } },
      { key: 'href', type: 'url', label: 'URL / path', default: '/', validation: { required: true } },
    ],
  },

  // Hero
  {
    key: 'hero.enabled',
    type: 'boolean',
    label: 'Show hero',
    group: 'hero',
    context: 'hero',
    default: true,
  },
  {
    key: 'hero.headline',
    type: 'text',
    label: 'Headline',
    group: 'hero',
    context: 'hero',
    default: '',
    validation: { maxLength: 120 },
    visibleIf: { key: 'hero.enabled', equals: true },
  },
  {
    key: 'hero.subhead',
    type: 'textarea',
    label: 'Supporting text',
    group: 'hero',
    context: 'hero',
    default: '',
    validation: { maxLength: 280 },
    visibleIf: { key: 'hero.enabled', equals: true },
  },
  {
    key: 'hero.ctaLabel',
    type: 'text',
    label: 'CTA label',
    group: 'hero',
    context: 'hero',
    default: 'Browse catalog',
    visibleIf: { key: 'hero.enabled', equals: true },
  },
  {
    key: 'hero.ctaHref',
    type: 'url',
    label: 'CTA link',
    group: 'hero',
    context: 'hero',
    default: '/search',
    visibleIf: { key: 'hero.enabled', equals: true },
  },
  {
    key: 'hero.imageUrl',
    type: 'image',
    label: 'Hero background image',
    description: 'Optional. Falls back to Ink gradient atmosphere.',
    group: 'hero',
    context: 'hero',
    default: '',
    visibleIf: { key: 'hero.enabled', equals: true },
  },
  {
    key: 'hero.style',
    type: 'select',
    label: 'Hero style',
    group: 'hero',
    context: 'hero',
    default: 'ink_gradient',
    options: [
      { value: 'ink_gradient', label: 'Ink + Emerald gradient' },
      { value: 'minimal', label: 'Minimal surface' },
      { value: 'image', label: 'Image backdrop' },
    ],
    visibleIf: { key: 'hero.enabled', equals: true },
  },

  // Homepage
  {
    key: 'homepage.showCategories',
    type: 'boolean',
    label: 'Show categories',
    group: 'homepage',
    context: 'categories',
    default: true,
  },
  {
    key: 'homepage.showFeatured',
    type: 'boolean',
    label: 'Show product grid',
    group: 'homepage',
    context: 'products',
    default: true,
  },
  {
    key: 'homepage.featuredMode',
    type: 'select',
    label: 'Featured products mode',
    group: 'homepage',
    context: 'products',
    default: 'featured',
    options: [
      { value: 'featured', label: 'Featured flag' },
      { value: 'all', label: 'All products' },
    ],
    visibleIf: { key: 'homepage.showFeatured', equals: true },
  },
  {
    key: 'homepage.trustBullets',
    type: 'repeater',
    label: 'Trust bullets',
    group: 'homepage',
    context: 'hero',
    default: [{ text: 'Instant delivery' }, { text: 'Secure checkout' }, { text: 'Seller-backed support' }],
    itemFields: [{ key: 'text', type: 'text', label: 'Bullet', default: '', validation: { maxLength: 80 } }],
  },
  {
    key: 'homepage.footerNote',
    type: 'richtext',
    label: 'Homepage note',
    description: 'Safe plain/markdown-ish text shown below the grid (no scripts).',
    group: 'homepage',
    context: 'footer',
    default: '',
    validation: { maxLength: 500 },
  },

  // Product card
  {
    key: 'product.cardStyle',
    type: 'select',
    label: 'Product card style',
    group: 'product',
    context: 'products',
    default: 'elevated',
    options: [
      { value: 'elevated', label: 'Elevated card' },
      { value: 'bordered', label: 'Bordered' },
      { value: 'minimal', label: 'Minimal' },
    ],
  },
  {
    key: 'product.showTypeBadge',
    type: 'boolean',
    label: 'Show product type badge',
    group: 'product',
    context: 'products',
    default: true,
  },
  {
    key: 'product.showDeliveryBadge',
    type: 'boolean',
    label: 'Show delivery mode badge',
    group: 'product',
    context: 'product',
    default: true,
  },

  // Footer
  {
    key: 'footer.enabled',
    type: 'boolean',
    label: 'Show footer',
    group: 'footer',
    context: 'footer',
    default: true,
  },
  {
    key: 'footer.text',
    type: 'textarea',
    label: 'Footer text',
    group: 'footer',
    context: 'footer',
    default: '',
    visibleIf: { key: 'footer.enabled', equals: true },
    validation: { maxLength: 240 },
  },
  {
    key: 'footer.links',
    type: 'repeater',
    label: 'Footer links',
    group: 'footer',
    context: 'footer',
    default: [],
    visibleIf: { key: 'footer.enabled', equals: true },
    itemFields: [
      { key: 'label', type: 'text', label: 'Label', default: '' },
      { key: 'href', type: 'url', label: 'URL / path', default: '/' },
    ],
  },
];

function defaultsFromSchema(fields: ThemeSettingField[]): Record<string, unknown> {
  let out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.default !== undefined) {
      out = setByPath(out, f.key, f.default);
    }
  }
  return out;
}

export const marketplaceThemeDefinition = defineTheme({
  manifest: {
    id: 'neostore.theme.marketplace',
    name: 'Marketplace',
    description: 'Premium Ink + Emerald marketplace storefront. Responsive-first.',
    author: 'NeoStore Official',
    version: '1.0.0',
    compatibility: { minCore: '0.4.0', maxCore: '0.x' },
    layouts: ['home', 'product', 'category', 'search'],
    sections: ['header', 'hero', 'categories', 'products', 'product_detail', 'footer'],
    groups,
    previewRoutes: [
      { id: 'home', label: 'Home', path: '/' },
      { id: 'product', label: 'Product', path: '/product' },
    ],
  },
  schema,
  defaults: defaultsFromSchema(schema),
});
