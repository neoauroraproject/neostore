'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  createTranslator,
  normalizeLocale,
  type Locale,
  dirForLocale,
} from '@neostore/i18n';

/** Shared across admin + storefront so language follows the user. */
export const LOCALE_STORAGE_KEY = 'ns_locale';

type I18nValue = ReturnType<typeof createTranslator> & {
  setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en');

  useEffect(() => {
    try {
      const saved = normalizeLocale(
        localStorage.getItem(LOCALE_STORAGE_KEY) || localStorage.getItem('ns_admin_locale'),
      );
      setLocaleState(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = locale;
    document.documentElement.dir = dirForLocale(locale);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
      localStorage.setItem('ns_admin_locale', locale);
    } catch {
      /* ignore */
    }
  }, [locale]);

  const value = useMemo(() => {
    const tr = createTranslator(locale);
    return {
      ...tr,
      setLocale: (next: Locale) => setLocaleState(normalizeLocale(next)),
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    const tr = createTranslator('en');
    return { ...tr, setLocale: (_: Locale) => undefined };
  }
  return ctx;
}
