/**
 * Telegram WebApp helpers — single source for Mini App chrome.
 * Design: app-native shell; colors prefer themeParams, then store branding.
 */

export type TelegramThemeParams = {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  destructive_text_color?: string;
};

export type TelegramWebApp = {
  initData?: string;
  initDataUnsafe?: { user?: { id: number; first_name?: string; username?: string }; start_param?: string };
  ready: () => void;
  expand: () => void;
  close?: () => void;
  themeParams?: TelegramThemeParams;
  colorScheme?: 'light' | 'dark';
  platform?: string;
  isExpanded?: boolean;
  viewportHeight?: number;
  viewportStableHeight?: number;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
  MainButton?: {
    text: string;
    color: string;
    textColor: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setText: (t: string) => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
    show: () => void;
    hide: () => void;
    enable: () => void;
    disable: () => void;
    showProgress: (leaveActive?: boolean) => void;
    hideProgress: () => void;
    setParams: (p: Record<string, unknown>) => void;
  };
  BackButton?: {
    isVisible: boolean;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
    show: () => void;
    hide: () => void;
  };
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp || null;
}

export function isTelegramMiniApp(): boolean {
  const wa = getWebApp();
  if (wa?.initData) return true;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('tg') === '1';
}

export function applyTelegramTheme(root: HTMLElement = document.documentElement) {
  const wa = getWebApp();
  const tp = wa?.themeParams || {};
  const bg = tp.bg_color || '#F8FAFC';
  const text = tp.text_color || '#1E293B';
  const muted = tp.hint_color || '#64748B';
  const accent = tp.button_color || tp.link_color || '#3B82F6';
  const accentInk = tp.button_text_color || '#FFFFFF';
  const surface = tp.secondary_bg_color || tp.section_bg_color || '#FFFFFF';
  const cta = '#F97316';

  root.style.setProperty('--tma-bg', bg);
  root.style.setProperty('--tma-surface', surface);
  root.style.setProperty('--tma-ink', text);
  root.style.setProperty('--tma-muted', muted);
  root.style.setProperty('--tma-accent', accent);
  root.style.setProperty('--tma-accent-ink', accentInk);
  root.style.setProperty('--tma-cta', cta);
  root.style.setProperty('--tma-cta-ink', '#FFFFFF');
  root.style.setProperty('--tma-border', wa?.colorScheme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)');
  root.style.setProperty('--tma-safe-bottom', 'env(safe-area-inset-bottom, 0px)');
  root.dataset.tma = '1';
  root.dataset.tmaScheme = wa?.colorScheme || 'light';

  try {
    wa?.setHeaderColor?.(tp.header_bg_color || bg);
    wa?.setBackgroundColor?.(bg);
  } catch {
    /* older clients */
  }
}

export function haptic(kind: 'select' | 'light' | 'success' | 'error' = 'select') {
  const h = getWebApp()?.HapticFeedback;
  try {
    if (kind === 'select') h?.selectionChanged?.();
    else if (kind === 'light') h?.impactOccurred?.('light');
    else if (kind === 'success') h?.notificationOccurred?.('success');
    else h?.notificationOccurred?.('error');
  } catch {
    /* ignore */
  }
}

export function storefrontPublicBase(): string {
  if (typeof window !== 'undefined') return window.location.origin;
  return (
    process.env.NEXT_PUBLIC_STOREFRONT_URL ||
    process.env.STOREFRONT_PUBLIC_URL ||
    process.env.STOREFRONT_URL ||
    ''
  ).replace(/\/$/, '');
}

export function miniAppPath(slug: string, path = '') {
  const p = path.startsWith('/') ? path : path ? `/${path}` : '';
  return `/tma/${slug}${p}`;
}
