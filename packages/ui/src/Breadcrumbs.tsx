import type { CSSProperties, ReactNode } from 'react';
import { Icon } from './Icon';

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({
  items,
  style,
  renderLink,
}: {
  items: Crumb[];
  style?: CSSProperties;
  /** Provide Next Link (or similar) for client-side navigation. Default: <a>. */
  renderLink?: (props: { href: string; children: ReactNode; style?: CSSProperties }) => ReactNode;
}) {
  const link = (href: string, children: ReactNode, s?: CSSProperties) =>
    renderLink ? (
      renderLink({ href, children, style: s })
    ) : (
      <a href={href} style={s}>
        {children}
      </a>
    );

  return (
    <nav aria-label="Breadcrumb" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, ...style }}>
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <span key={`${item.label}-${i}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {i > 0 ? <Icon name="chevron" size={14} style={{ color: 'var(--ns-faint)' }} /> : null}
            {item.href && !last ? (
              link(item.href, item.label, {
                color: 'var(--ns-muted)',
                fontSize: 'var(--ns-text-sm)',
                fontWeight: 500,
              })
            ) : (
              <span
                style={{
                  color: last ? 'var(--ns-ink)' : 'var(--ns-muted)',
                  fontSize: 'var(--ns-text-sm)',
                  fontWeight: last ? 600 : 500,
                }}
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
