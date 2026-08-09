import type { CSSProperties, ReactNode, TableHTMLAttributes } from 'react';

export function Table({
  children,
  style,
  ...rest
}: TableHTMLAttributes<HTMLTableElement> & { children: ReactNode }) {
  return (
    <div style={{ overflowX: 'auto', borderRadius: 'var(--ns-radius-md)', border: '1px solid var(--ns-border)', ...style }}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 'var(--ns-text-sm)',
          background: 'var(--ns-surface-elevated)',
        }}
        {...rest}
      >
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead>
      <tr style={{ background: 'var(--ns-surface-sunken)', textAlign: 'left' }}>{children}</tr>
    </thead>
  );
}

export function Th({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <th
      style={{
        padding: '12px 14px',
        fontSize: 'var(--ns-text-xs)',
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        color: 'var(--ns-muted)',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function Tr({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <tr
      style={{
        borderTop: '1px solid var(--ns-border)',
        ...style,
      }}
    >
      {children}
    </tr>
  );
}

export function Td({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return (
    <td style={{ padding: '14px', color: 'var(--ns-ink)', verticalAlign: 'middle', ...style }}>{children}</td>
  );
}
