'use client';

import type { CSSProperties, TextareaHTMLAttributes } from 'react';
import { forwardRef } from 'react';

const field: CSSProperties = {
  width: '100%',
  minHeight: 104,
  padding: '12px 14px',
  borderRadius: 'var(--ns-radius-md)',
  border: '1px solid var(--ns-border)',
  background: 'var(--ns-surface-elevated)',
  color: 'var(--ns-ink)',
  outline: 'none',
  resize: 'vertical',
  lineHeight: 'var(--ns-leading-normal)',
  transition: 'border-color var(--ns-duration-fast) var(--ns-ease), box-shadow var(--ns-duration-fast) var(--ns-ease)',
};

export type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { style, onFocus, onBlur, ...rest },
  ref,
) {
  return (
    <textarea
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
    />
  );
});
