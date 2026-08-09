'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    Telegram?: { WebApp?: { ready?: () => void } };
  }
}

/** Signals Telegram when the storefront runs inside a real Mini App WebView. */
export function TelegramReady() {
  useEffect(() => {
    try {
      window.Telegram?.WebApp?.ready?.();
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}
