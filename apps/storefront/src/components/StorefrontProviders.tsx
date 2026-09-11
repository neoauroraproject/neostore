'use client';

import { I18nProvider } from '@/lib/i18n';
import { TelegramReady } from '@/components/TelegramReady';

export function StorefrontProviders({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <TelegramReady />
      {children}
    </I18nProvider>
  );
}
