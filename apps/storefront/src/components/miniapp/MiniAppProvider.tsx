'use client';

import { useEffect, useState, createContext, useContext, type ReactNode } from 'react';
import { getApiBase } from '@/lib/catalog';
import { setCustomerIdentity, getCustomerSession } from '@/lib/customer-session';
import {
  applyTelegramTheme,
  getWebApp,
  isTelegramMiniApp,
  type TelegramWebApp,
} from '@/lib/telegram-webapp';

type MiniAppCtx = {
  ready: boolean;
  authenticated: boolean;
  webApp: TelegramWebApp | null;
  error: string;
};

const Ctx = createContext<MiniAppCtx>({
  ready: false,
  authenticated: false,
  webApp: null,
  error: '',
});

export function useMiniApp() {
  return useContext(Ctx);
}

async function ensureScript(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.Telegram?.WebApp) return;
  const existing = document.querySelector('script[data-telegram-web-app]');
  if (existing) {
    await new Promise<void>((resolve) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      setTimeout(() => resolve(), 1500);
    });
    return;
  }
  await new Promise<void>((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js';
    s.async = true;
    s.dataset.telegramWebApp = '1';
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.head.appendChild(s);
    setTimeout(() => resolve(), 2500);
  });
}

export function MiniAppProvider({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const [state, setState] = useState<MiniAppCtx>({
    ready: false,
    authenticated: Boolean(typeof window !== 'undefined' && getCustomerSession()),
    webApp: null,
    error: '',
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureScript();
      if (cancelled) return;
      const wa = getWebApp();
      try {
        wa?.ready();
        wa?.expand();
      } catch {
        /* ignore */
      }
      applyTelegramTheme();

      let authenticated = Boolean(getCustomerSession());
      let error = '';
      const initData = wa?.initData || '';
      if (initData && slug) {
        try {
          const res = await fetch(`${getApiBase()}/telegram/session`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ slug, initData }),
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.message || json.error || 'Telegram login failed');
          const sessionToken = String(json.sessionToken || '');
          const customerToken = String(json.customer?.token || '');
          if (sessionToken) {
            setCustomerIdentity({ sessionToken, customerToken: customerToken || undefined });
            authenticated = true;
          }
        } catch (e: any) {
          error = e?.message || 'Could not sign in with Telegram';
        }
      } else if (isTelegramMiniApp() && !authenticated) {
        error = 'Open this store from the Telegram bot Menu Button to sign in automatically.';
      }

      if (!cancelled) {
        setState({ ready: true, authenticated, webApp: wa, error });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}
