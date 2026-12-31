'use client';

import { colors, typography } from '@sharp15/ui';

export interface BarDatum {
  label: string;
  value: number;
  sublabel?: string;
}

/** Calm, large bar chart (SVG). No animation, no flashing. */
export function BarChart({
  data,
  max = 100,
  ariaLabel,
  height = 220,
}: {
  data: BarDatum[];
  max?: number;
  ariaLabel: string;
  height?: number;
}) {
  if (data.length === 0) return null;
  const gap = 10;
  const barWidth = 44;
  const left = 8;
  const width = Math.max(320, left * 2 + data.length * (barWidth + gap));
  const chartHeight = height - 64;
  return (
    <div style={{ overflowX: 'auto' }}>
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        style={{ maxWidth: width + 40, display: 'block' }}
      >
        <line
          x1={0}
          x2={width}
          y1={chartHeight + 10}
          y2={chartHeight + 10}
          stroke={colors.border}
          strokeWidth={2}
        />
        {data.map((d, i) => {
          const value = Math.max(0, Math.min(max, d.value));
          const h = Math.round((value / max) * chartHeight);
          const x = left + i * (barWidth + gap);
          const y = chartHeight + 10 - h;
          return (
            <g key={`${d.label}-${i}`}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={Math.max(2, h)}
                rx={8}
                fill={d.value > 0 ? colors.teal : colors.border}
              />
              {d.value > 0 ? (
                <text
                  x={x + barWidth / 2}
                  y={y - 8}
                  textAnchor="middle"
                  fontSize={18}
                  fontWeight={700}
                  fill={colors.ink}
                >
                  {Math.round(d.value)}
                </text>
              ) : null}
              <text
                x={x + barWidth / 2}
                y={chartHeight + 34}
                textAnchor="middle"
                fontSize={16}
                fill={colors.inkSoft}
                fontFamily={typography.fontFamily}
              >
                {d.label}
              </text>
            </g>
          );
        })}
        <text x={0} y={height - 6} fontSize={15} fill={colors.inkSoft}>
          {data[data.length - 1]?.sublabel ?? ''}
        </text>
      </svg>
    </div>
  );
}
