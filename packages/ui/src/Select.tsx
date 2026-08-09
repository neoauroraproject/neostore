'use client';

import type { CSSProperties, SelectHTMLAttributes } from 'react';
import { forwardRef } from 'react';

const field: CSSProperties = {
  width: '100%',
  height: 44,
  padding: '0 36px 0 14px',
  borderRadius: 'var(--ns-radius-md)',
  border: '1px solid var(--ns-border)',
  background: 'var(--ns-surface-elevated)',
  color: 'var(--ns-ink)',
  outline: 'none',
  appearance: 'none',
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%235b6573' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 12px center',
  transition: 'border-color var(--ns-duration-fast) var(--ns-ease), box-shadow var(--ns-duration-fast) var(--ns-ease)',
};

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { style, onFocus, onBlur, children, ...rest },
  ref,
) {
  return (
    <select
      ref={ref}
      style={{ ...field, ...style }}
      onFocus={(e) => {
        e.currentTarget.style.borderColor = 'var(--ns-focus)';
        e.currentTarget.style.boxShadow = '0 0 0 3px var(--ns-accent-soft)';
        onFocus?.(e);
      }}
      onBlur={(e) => {
        e.currentTarget.style.borderColor = 'var(--ns-border)';
        e.currentTarget.style.boxShadow = 'none';
        onBlur?.(e);
      }}
      {...rest}
    >
      {children}
    </select>
  );
});
