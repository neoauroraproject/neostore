import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Tone = 'info' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, { bg: string; color: string; icon: IconName }> = {
  info: { bg: 'var(--ns-accent-soft)', color: 'var(--ns-accent-ink)', icon: 'spark' },
  success: { bg: 'var(--ns-success-soft)', color: 'var(--ns-success)', icon: 'check' },
  warning: { bg: 'var(--ns-warning-soft)', color: 'var(--ns-warning)', icon: 'alert' },
  danger: { bg: 'var(--ns-danger-soft)', color: 'var(--ns-danger)', icon: 'alert' },
};

export function Alert({
  tone = 'info',
  title,
  children,
  style,
}: {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  const t = tones[tone];
  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        gap: 12,
        padding: '12px 14px',
        borderRadius: 'var(--ns-radius-md)',
        background: t.bg,
        color: t.color,
        fontSize: 'var(--ns-text-sm)',
        ...style,
      }}
    >
      <Icon name={t.icon} size={18} style={{ marginTop: 1 }} />
      <div style={{ minWidth: 0 }}>
        {title ? <strong style={{ display: 'block', marginBottom: 2 }}>{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}
