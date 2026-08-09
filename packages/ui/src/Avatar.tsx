import type { CSSProperties, HTMLAttributes } from 'react';

export function Avatar({
  name,
  src,
  size = 36,
  style,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  name?: string;
  src?: string;
  size?: number;
}) {
  const initials = (name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div
      aria-hidden={!name}
      style={{
        width: size,
        height: size,
        borderRadius: '999px',
        background: 'var(--ns-accent-soft)',
        color: 'var(--ns-accent-ink)',
        display: 'grid',
        placeItems: 'center',
        fontSize: size * 0.34,
        fontWeight: 700,
        overflow: 'hidden',
        flexShrink: 0,
        ...style,
      }}
      {...rest}
    >
      {src ? (
        <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' } as CSSProperties} />
      ) : (
        initials
      )}
    </div>
  );
}
