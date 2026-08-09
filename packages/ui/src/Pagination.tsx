'use client';

import type { CSSProperties } from 'react';
import { Button } from './Button';
import { Icon } from './Icon';

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
  style,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  style?: CSSProperties;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 12,
        alignItems: 'center',
        justifyContent: 'space-between',
        ...style,
      }}
    >
      <span style={{ color: 'var(--ns-muted)', fontSize: 'var(--ns-text-sm)' }}>
        {from}–{to} of {total}
      </span>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <Icon name="chevron" size={16} style={{ transform: 'rotate(180deg)' }} />
          Prev
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Next
          <Icon name="chevron" size={16} />
        </Button>
      </div>
    </div>
  );
}
