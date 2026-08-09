/** Theme setting field types supported by the schema-driven editor. */
export type ThemeFieldType =
  | 'text'
  | 'textarea'
  | 'richtext'
  | 'image'
  | 'color'
  | 'boolean'
  | 'select'
  | 'number'
  | 'url'
  | 'repeater';

export type ThemeViewport = 'desktop' | 'tablet' | 'mobile';

export interface ThemeFieldValidation {
  required?: boolean;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}

export interface ThemeVisibilityRule {
  /** Dot-path key of another setting */
  key: string;
  equals?: unknown;
  notEquals?: unknown;
  truthy?: boolean;
}

export interface ThemeSettingField {
  key: string;
  type: ThemeFieldType;
  label: string;
  description?: string;
  default?: unknown;
  group?: string;
  options?: { value: string; label: string }[];
  /** For repeater: nested fields (no nested repeaters) */
  itemFields?: Omit<ThemeSettingField, 'itemFields' | 'group'>[];
  validation?: ThemeFieldValidation;
  visibleIf?: ThemeVisibilityRule | ThemeVisibilityRule[];
  /** Right-panel contextual scope when user focuses a preview region */
  context?: 'header' | 'hero' | 'categories' | 'products' | 'product' | 'footer' | 'global';
}

export interface ThemeManifest {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  compatibility: { minCore: string; maxCore?: string };
  layouts: string[];
  sections: string[];
  groups: { id: string; label: string; description?: string }[];
  previewRoutes?: { id: string; label: string; path: string }[];
}

export interface ThemeDefinition {
  manifest: ThemeManifest;
  schema: ThemeSettingField[];
  defaults: Record<string, unknown>;
}

export interface ResolvedTheme {
  id: string;
  version: string;
  name: string;
  schema: ThemeSettingField[];
  groups: ThemeManifest['groups'];
  layouts: string[];
  sections: string[];
  config: Record<string, unknown>;
  source: 'published' | 'draft' | 'defaults';
  cssVars: Record<string, string>;
}

export function defineTheme(theme: ThemeDefinition): ThemeDefinition {
  return theme;
}

export function getByPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return cur;
}

export function setByPath(obj: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const parts = path.split('.');
  const root = { ...obj };
  let cur: Record<string, unknown> = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    const next = cur[p];
    cur[p] = next && typeof next === 'object' && !Array.isArray(next) ? { ...(next as object) } : {};
    cur = cur[p] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
  return root;
}

export function deepMerge(
  base: Record<string, unknown>,
  overlay: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!overlay) return { ...base };
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(overlay)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      typeof out[k] === 'object' &&
      out[k] &&
      !Array.isArray(out[k])
    ) {
      out[k] = deepMerge(out[k] as Record<string, unknown>, v as Record<string, unknown>);
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function isFieldVisible(field: ThemeSettingField, config: Record<string, unknown>): boolean {
  if (!field.visibleIf) return true;
  const rules = Array.isArray(field.visibleIf) ? field.visibleIf : [field.visibleIf];
  return rules.every((rule) => {
    const val = getByPath(config, rule.key);
    if (rule.truthy != null) return rule.truthy ? Boolean(val) : !val;
    if (rule.equals !== undefined) return val === rule.equals;
    if (rule.notEquals !== undefined) return val !== rule.notEquals;
    return true;
  });
}

export function validateThemeConfig(
  schema: ThemeSettingField[],
  config: Record<string, unknown>,
): { ok: boolean; errors: { key: string; message: string }[] } {
  const errors: { key: string; message: string }[] = [];
  for (const field of schema) {
    if (!isFieldVisible(field, config)) continue;
    const value = getByPath(config, field.key);
    const v = field.validation;
    if (!v) continue;
    if (v.required && (value === undefined || value === null || value === '')) {
      errors.push({ key: field.key, message: `${field.label} is required` });
      continue;
    }
    if (typeof value === 'string') {
      if (v.minLength != null && value.length < v.minLength) {
        errors.push({ key: field.key, message: `${field.label} is too short` });
      }
      if (v.maxLength != null && value.length > v.maxLength) {
        errors.push({ key: field.key, message: `${field.label} is too long` });
      }
      if (v.pattern) {
        try {
          if (!new RegExp(v.pattern).test(value)) {
            errors.push({ key: field.key, message: `${field.label} is invalid` });
          }
        } catch {
          /* ignore bad pattern in schema */
        }
      }
    }
    if (typeof value === 'number') {
      if (v.min != null && value < v.min) errors.push({ key: field.key, message: `${field.label} is too small` });
      if (v.max != null && value > v.max) errors.push({ key: field.key, message: `${field.label} is too large` });
    }
  }
  return { ok: errors.length === 0, errors };
}

/** Strip unknown top-level keys not present in schema (safety: config is data-only). */
export function sanitizeThemeConfig(
  schema: ThemeSettingField[],
  input: Record<string, unknown>,
): Record<string, unknown> {
  const allowedRoots = new Set(schema.map((f) => f.key.split('.')[0]));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input || {})) {
    if (allowedRoots.has(k)) out[k] = v;
  }
  return out;
}

/**
 * Build CSS custom properties from resolved color/typography settings.
 * Themes declare keys; Core only maps known token paths (never executes code).
 */
export function configToCssVars(config: Record<string, unknown>): Record<string, string> {
  const colors = (config.colors || {}) as Record<string, unknown>;
  const typography = (config.typography || {}) as Record<string, unknown>;
  const layout = (config.layout || {}) as Record<string, unknown>;
  const vars: Record<string, string> = {};

  const map: Record<string, string> = {
    primary: '--ns-theme-primary',
    accent: '--ns-theme-accent',
    background: '--ns-theme-bg',
    surface: '--ns-theme-surface',
    text: '--ns-theme-text',
    muted: '--ns-theme-muted',
    border: '--ns-theme-border',
  };
  for (const [k, css] of Object.entries(map)) {
    if (typeof colors[k] === 'string' && colors[k]) vars[css] = String(colors[k]);
  }
  if (typeof typography.headingFont === 'string' && typography.headingFont) {
    vars['--ns-theme-font-display'] = String(typography.headingFont);
  }
  if (typeof typography.bodyFont === 'string' && typography.bodyFont) {
    vars['--ns-theme-font-body'] = String(typography.bodyFont);
  }
  if (typeof typography.baseSize === 'number') {
    vars['--ns-theme-font-size'] = `${typography.baseSize}px`;
  }
  if (typeof layout.contentMaxWidth === 'number') {
    vars['--ns-theme-content-max'] = `${layout.contentMaxWidth}px`;
  }
  return vars;
}

export function resolveThemeConfig(
  definition: ThemeDefinition,
  published?: Record<string, unknown> | null,
  draft?: Record<string, unknown> | null,
  mode: 'published' | 'draft' = 'published',
): ResolvedTheme {
  const base = deepMerge({}, definition.defaults);
  const withPublished = deepMerge(base, published || {});
  const config =
    mode === 'draft' && draft && Object.keys(draft).length
      ? deepMerge(withPublished, draft)
      : withPublished;

  return {
    id: definition.manifest.id,
    version: definition.manifest.version,
    name: definition.manifest.name,
    schema: definition.schema,
    groups: definition.manifest.groups,
    layouts: definition.manifest.layouts,
    sections: definition.manifest.sections,
    config,
    source:
      mode === 'draft' && draft && Object.keys(draft).length
        ? 'draft'
        : published && Object.keys(published).length
          ? 'published'
          : 'defaults',
    cssVars: configToCssVars(config),
  };
}
