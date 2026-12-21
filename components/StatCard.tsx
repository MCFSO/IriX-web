'use client';

import { Card, Statistic, Tag, theme } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';

type StatCardProps = {
  title: string;
  value: number | string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  precision?: number;
  /** 传入才显示环比标签 */
  delta?: number;
  hint?: string;
  icon?: React.ReactNode;
  accent?: string;
};

export default function StatCard({
  title,
  value,
  prefix,
  suffix,
  precision,
  delta,
  hint,
  icon,
  accent = '#4f46e5',
}: StatCardProps) {
  const { token } = theme.useToken();
  const up = (delta ?? 0) >= 0;

  return (
    <Card variant="outlined" styles={{ body: { padding: 18 } }} style={{ height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 13, color: token.colorTextSecondary }}>{title}</span>
        {icon && (
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              display: 'grid',
              placeItems: 'center',
              color: accent,
              background: `${accent}1a`,
              fontSize: 15,
            }}
          >
            {icon}
          </span>
        )}
      </div>

      <Statistic
        value={value}
        precision={typeof value === 'number' ? precision : undefined}
        prefix={prefix}
        suffix={suffix}
        valueStyle={{
          fontSize: 26,
          fontWeight: 600,
          letterSpacing: '-0.02em',
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.25,
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginTop: 10,
          flexWrap: 'wrap',
          minHeight: 22,
        }}
      >
        {delta !== undefined && (
          <Tag
            color={up ? 'success' : 'error'}
            style={{ marginInlineEnd: 0, fontSize: 12, lineHeight: '18px' }}
          >
            {up ? <ArrowUpOutlined /> : <ArrowDownOutlined />} {Math.abs(delta)}%
          </Tag>
        )}
        {hint && (
          <span style={{ fontSize: 12, color: token.colorTextTertiary }}>{hint}</span>
        )}
      </div>
    </Card>
  );
}
