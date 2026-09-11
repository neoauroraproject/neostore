'use client';

import type { Locale } from '@neostore/i18n';
import { useI18n } from '../lib/i18n';

export function LanguageSwitcher({ compact, dark }: { compact?: boolean; dark?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {!compact ? (
        <span style={{ color: dark ? 'var(--ns-platform-rail-text)' : 'var(--ns-muted)' }}>
          {t('common.language')}
        </span>
      ) : null}
      <select
        aria-label={t('common.language')}
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        style={{
          height: 32,
          borderRadius: 8,
          border: '1px solid var(--ns-border)',
          paddingInline: 8,
          background: dark ? 'rgba(255,255,255,0.08)' : 'var(--ns-surface)',
          color: dark ? '#fff' : 'var(--ns-ink)',
          font: 'inherit',
          cursor: 'pointer',
        }}
      >
        <option value="en">English</option>
        <option value="fa">فارسی</option>
        <option value="ar">العربية</option>
      </select>
    </label>
  );
}
