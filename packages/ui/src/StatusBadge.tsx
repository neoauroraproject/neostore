import type { CSSProperties, ReactNode } from 'react';
import { Badge } from './Badge';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

const map: Record<string, Tone> = {
  active: 'success',
  completed: 'success',
  delivered: 'success',
  approved: 'success',
  draft: 'neutral',
  pending: 'warning',
  processing: 'warning',
  paid: 'accent',
  archived: 'neutral',
  cancelled: 'danger',
  canceled: 'danger',
  failed: 'danger',
  rejected: 'danger',
  refunded: 'warning',
};

export function StatusBadge({
  status,
  children,
  style,
}: {
  status: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  const key = status.toLowerCase();
  const tone = map[key] || 'neutral';
  return (
    <Badge tone={tone} style={style}>
      {children ?? status}
    </Badge>
  );
}
