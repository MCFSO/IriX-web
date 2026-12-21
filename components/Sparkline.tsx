'use client';

import { useId } from 'react';

type SparklineProps = {
  data: number[];
  color?: string;
  height?: number;
};

/**
 * 轻量 SVG 走势图，不引入额外图表依赖。
 * preserveAspectRatio="none" 让路径随容器拉伸，用 non-scaling-stroke 保持描边粗细。
 */
export default function Sparkline({ data, color = '#4f46e5', height = 96 }: SparklineProps) {
  const rawId = useId();
  const gradientId = `spark-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

  const width = 600;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const step = data.length > 1 ? width / (data.length - 1) : width;

  const y = (value: number) => height - 8 - ((value - min) / span) * (height - 22);

  const line = data
    .map((value, index) => `${index === 0 ? 'M' : 'L'} ${(index * step).toFixed(2)} ${y(value).toFixed(2)}`)
    .join(' ');

  const area = `${line} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      preserveAspectRatio="none"
      role="img"
      aria-label="走势图"
      style={{ display: 'block' }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.30" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
