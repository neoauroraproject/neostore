'use client';

import type { CSSProperties, ReactNode } from 'react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Icon } from './Icon';

type ToastTone = 'neutral' | 'success' | 'danger';

type ToastItem = {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
};

type ToastContextValue = {
  push: (t: Omit<ToastItem, 'id'>) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev, { ...t, id }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, 3200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        style={{
          position: 'fixed',
          right: 16,
          bottom: 16,
          zIndex: 90,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          width: 'min(100% - 32px, 340px)',
        }}
      >
        {items.map((t) => (
          <div
            key={t.id}
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
              padding: '12px 14px',
              borderRadius: 'var(--ns-radius-md)',
              background: 'var(--ns-ink)',
              color: '#fff',
              boxShadow: 'var(--ns-shadow-lg)',
              borderLeft:
                t.tone === 'success'
                  ? '3px solid var(--ns-accent-hover)'
                  : t.tone === 'danger'
                    ? '3px solid #f87171'
                    : '3px solid transparent',
            }}
          >
            <Icon
              name={t.tone === 'success' ? 'check' : t.tone === 'danger' ? 'alert' : 'spark'}
              size={18}
              style={{ marginTop: 2 }}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: 'var(--ns-text-sm)' }}>{t.title}</div>
              {t.description ? (
                <div style={{ opacity: 0.8, fontSize: 'var(--ns-text-xs)', marginTop: 2 }}>{t.description}</div>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
