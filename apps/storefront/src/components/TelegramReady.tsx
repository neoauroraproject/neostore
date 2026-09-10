'use client';

import { useEffect } from 'react';

/** Lightweight ready() for non-/tma pages; Mini App shell does full bootstrap. */
export function TelegramReady() {
  useEffect(() => {
    if (document.querySelector('script[data-telegram-web-app]')) return;
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.async = true;
    s.dataset.telegramWebApp = '1';
    s.onload = () => {
      try {
        window.Telegram?.WebApp?.ready?.();
      } catch {
        /* ignore */
      }
    };
    document.head.appendChild(s);
  }, []);
  return null;
}
