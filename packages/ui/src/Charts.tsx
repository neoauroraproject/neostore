import type { CSSProperties } from 'react';

export function Sparkline({
  values,
  width = 120,
  height = 36,
  stroke = 'var(--ns-accent)',
  style,
}: {
  values: number[];
  width?: number;
  height?: number;
  stroke?: string;
  style?: CSSProperties;
}) {
  if (!values.length) return <div style={{ width, height, ...style }} />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const pts = values
    .map((v, i) => {
      const x = values.length === 1 ? width / 2 : (i / (values.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={style} aria-hidden>
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts} />
    </svg>
  );
}

export function AreaChart({
  points,
  width = 560,
  height = 180,
  valueKey = 'value',
  style,
}: {
  points: Array<Record<string, unknown>>;
  width?: number;
  height?: number;
  valueKey?: string;
  style?: CSSProperties;
}) {
  const values = points.map((p) => Number(p[valueKey] || 0));
  if (!values.length) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--ns-muted)', ...style }}>
        No data
      </div>
    );
  }
  const max = Math.max(...values, 1);
  const pad = 8;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const coords = values.map((v, i) => {
    const x = pad + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW);
    const y = pad + innerH - (v / max) * innerH;
    return { x, y };
  });
  const line = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const area = `${pad},${pad + innerH} ${line} ${pad + innerW},${pad + innerH}`;

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={style} role="img">
      <defs>
        <linearGradient id="nsArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--ns-accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--ns-accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={area} fill="url(#nsArea)" />
      <polyline fill="none" stroke="var(--ns-accent)" strokeWidth="2.5" strokeLinejoin="round" points={line} />
    </svg>
  );
}

export function BarChart({
  points,
  width = 560,
  height = 180,
  valueKey = 'value',
  style,
}: {
  points: Array<Record<string, unknown>>;
  width?: number;
  height?: number;
  valueKey?: string;
  style?: CSSProperties;
}) {
  const values = points.map((p) => Number(p[valueKey] || 0));
  if (!values.length) {
    return (
      <div style={{ height, display: 'grid', placeItems: 'center', color: 'var(--ns-muted)', ...style }}>
        No data
      </div>
    );
  }
  const max = Math.max(...values, 1);
  const gap = 6;
  const barW = Math.max(4, (width - gap * (values.length + 1)) / values.length);

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={style} role="img">
      {values.map((v, i) => {
        const h = (v / max) * (height - 16);
        const x = gap + i * (barW + gap);
        const y = height - 8 - h;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={h}
            rx={4}
            fill="var(--ns-accent)"
            opacity={0.85}
          />
        );
      })}
    </svg>
  );
}
