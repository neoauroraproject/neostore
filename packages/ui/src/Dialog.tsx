'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useEffect } from 'react';
import { Icon } from './Icon';
import { Button } from './Button';

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  style,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  style?: CSSProperties;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        background: 'rgba(11, 15, 20, 0.45)',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(100%, 480px)',
          background: 'var(--ns-surface-elevated)',
          borderRadius: 'var(--ns-radius-lg)',
          boxShadow: 'var(--ns-shadow-lg)',
          border: '1px solid var(--ns-border)',
          ...style,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '18px 20px 0' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 'var(--ns-text-lg)', fontWeight: 700 }}>{title}</h2>
            {description ? (
              <p style={{ margin: '6px 0 0', color: 'var(--ns-muted)', fontSize: 'var(--ns-text-sm)' }}>{description}</p>
            ) : null}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close" style={{ width: 36, padding: 0 }}>
            <Icon name="close" size={18} />
          </Button>
        </div>
        {children ? <div style={{ padding: 20 }}>{children}</div> : null}
        {footer ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '0 20px 20px',
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
