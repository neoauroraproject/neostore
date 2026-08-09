'use client';

import type { CSSProperties, ReactNode } from 'react';
import { createContext, useContext, useState } from 'react';

type TabsContextValue = {
  value: string;
  setValue: (v: string) => void;
};

const TabsContext = createContext<TabsContextValue | null>(null);

export function Tabs({
  value: controlled,
  defaultValue,
  onValueChange,
  children,
  style,
}: {
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const [internal, setInternal] = useState(defaultValue || '');
  const value = controlled ?? internal;
  const setValue = (v: string) => {
    if (controlled === undefined) setInternal(v);
    onValueChange?.(v);
  };
  return (
    <TabsContext.Provider value={{ value, setValue }}>
      <div style={style}>{children}</div>
    </TabsContext.Provider>
  );
}

export function TabsList({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        gap: 4,
        padding: 4,
        background: 'var(--ns-surface-sunken)',
        borderRadius: 'var(--ns-radius-md)',
        overflowX: 'auto',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({
  value,
  children,
  style,
}: {
  value: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error('TabsTrigger must be used within Tabs');
  const active = ctx.value === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => ctx.setValue(value)}
      style={{
        flex: '0 0 auto',
        height: 36,
        padding: '0 14px',
        border: 'none',
        borderRadius: 'calc(var(--ns-radius-md) - 2px)',
        background: active ? 'var(--ns-surface-elevated)' : 'transparent',
        color: active ? 'var(--ns-ink)' : 'var(--ns-muted)',
        fontWeight: 600,
        fontSize: 'var(--ns-text-sm)',
        cursor: 'pointer',
        boxShadow: active ? 'var(--ns-shadow-sm)' : 'none',
        transition: 'background var(--ns-duration-fast) var(--ns-ease), color var(--ns-duration-fast) var(--ns-ease)',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function TabsContent({
  value,
  children,
  style,
}: {
  value: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error('TabsContent must be used within Tabs');
  if (ctx.value !== value) return null;
  return <div style={{ marginTop: 16, ...style }}>{children}</div>;
}
