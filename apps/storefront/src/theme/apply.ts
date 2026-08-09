import type { CSSProperties } from 'react';

export type ThemePayload = {
  id?: string;
  version?: string;
  name?: string;
  config?: Record<string, unknown>;
  cssVars?: Record<string, string>;
  sections?: string[];
  layouts?: string[];
};

export function themeRootStyle(theme?: ThemePayload | null): CSSProperties {
  const vars = theme?.cssVars || {};
  const style: Record<string, string> = {
    background: 'var(--ns-theme-bg, var(--ns-bg))',
    color: 'var(--ns-theme-text, var(--ns-ink))',
    fontFamily: 'var(--ns-theme-font-body, var(--ns-font-body))',
    fontSize: 'var(--ns-theme-font-size, 16px)',
  };
  for (const [k, v] of Object.entries(vars)) {
    style[k] = v;
  }
  // Bridge theme tokens → existing UI tokens when set
  if (vars['--ns-theme-accent']) style['--ns-accent'] = vars['--ns-theme-accent'];
  if (vars['--ns-theme-primary']) style['--ns-ink'] = vars['--ns-theme-primary'];
  if (vars['--ns-theme-bg']) style['--ns-bg'] = vars['--ns-theme-bg'];
  if (vars['--ns-theme-surface']) style['--ns-surface-elevated'] = vars['--ns-theme-surface'];
  if (vars['--ns-theme-text']) style['--ns-ink'] = vars['--ns-theme-text'];
  if (vars['--ns-theme-muted']) style['--ns-muted'] = vars['--ns-theme-muted'];
  if (vars['--ns-theme-border']) style['--ns-border'] = vars['--ns-theme-border'];
  if (vars['--ns-theme-font-display']) style['--ns-font-display'] = vars['--ns-theme-font-display'];
  if (vars['--ns-theme-font-body']) style['--ns-font-body'] = vars['--ns-theme-font-body'];
  return style as CSSProperties;
}

export function asRec(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
