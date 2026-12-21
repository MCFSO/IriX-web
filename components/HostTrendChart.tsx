'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, Empty, Flex, Select, Space, Typography, theme } from 'antd';
import { callIrix } from '@/lib/irix/browser';
import type { IrixHostMetrics } from '@/lib/irix/types';

const { Text } = Typography;

const RANGE_OPTIONS = [
  { value: 60, label: '1 小时' },
  { value: 360, label: '6 小时' },
  { value: 1440, label: '24 小时' },
];

const CPU_COLOR = '#4f46e5';
const MEM_COLOR = '#22c55e';

function timeLabel(ts: number, spanMinutes: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (spanMinutes > 360) return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 节点资源趋势（docs/host-metrics.md，仅 daemon 模式提供）：
 * 每分钟采样一次 CPU / 内存使用率（0-100%），最长 24 小时，长区间返回自动聚合后的点数。
 *
 * 初始数据由服务端传入（概览页 SSR），切换时长/每分钟刷新走 callIrix('/api/host/metrics')。
 */
export default function HostTrendChart({
  initial,
  fetcher,
}: {
  initial: IrixHostMetrics | null;
  /**
   * 自定义取数（管理后端模式下由父组件传：
   * `GET /api/backend/daemons/{id}/trend` → data.trend）。
   * 不传时直接调节点的 `GET /api/host/metrics`（daemon 模式）。
   */
  fetcher?: (minutes: number) => Promise<IrixHostMetrics>;
}) {
  const { token } = theme.useToken();
  const [minutes, setMinutes] = useState(1440);
  const [data, setData] = useState<IrixHostMetrics | null>(initial);
  const [loading, setLoading] = useState(false);

  const load = useCallback(
    async (m: number) => {
      setLoading(true);
      try {
        const next = fetcher
          ? await fetcher(m)
          : await callIrix<IrixHostMetrics>('/api/host/metrics', { query: { minutes: m } });
        setData(next);
      } catch {
        /* 趋势失败不打断概览页的其他内容 */
      } finally {
        setLoading(false);
      }
    },
    [fetcher],
  );

  useEffect(() => {
    if (minutes === 1440 && initial) return undefined; // 初始 24h 数据已由服务端给出
    const timer = setTimeout(() => {
      void load(minutes);
    }, 0);
    return () => clearTimeout(timer);
  }, [minutes, initial, load]);

  useEffect(() => {
    const timer = setInterval(() => {
      void load(minutes);
    }, 60000);
    return () => clearInterval(timer);
  }, [minutes, load]);

  const samples = data?.samples ?? [];
  const W = 1000;
  const H = 240;
  const PL = 44;
  const PR = 14;
  const PT = 12;
  const PB = 26;
  const plotW = W - PL - PR;
  const plotH = H - PT - PB;
  const from = data?.from ?? 0;
  const to = data?.to ?? 1;
  const xOf = (t: number) => PL + (plotW * (t - from)) / Math.max(1, to - from);
  const yOf = (v: number) => PT + plotH * (1 - Math.min(100, Math.max(0, v)) / 100);
  const linePath = (field: 'cpu' | 'mem') =>
    samples
      .map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(s.t).toFixed(1)},${yOf(s[field]).toFixed(1)}`)
      .join(' ');
  const spanMinutes = data?.minutes ?? minutes;
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => from + (to - from) * f);
  const gridColor = token.colorSplit;
  const textColor = token.colorTextTertiary;

  return (
    <Card
      title="节点资源趋势"
      loading={loading && samples.length === 0}
      extra={
        <Space wrap size={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            分钟级采样，长区间自动使用聚合数据
            {data ? ` · 每 ${data.stepSeconds} 秒一点` : ''}
          </Text>
          <Select
            size="small"
            style={{ width: 104 }}
            value={minutes}
            options={RANGE_OPTIONS}
            onChange={(value: number) => setMinutes(value)}
          />
        </Space>
      }
    >
      {samples.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无趋势采样数据（节点启动后每分钟采样一次，约一分钟后出现第一个点）"
        />
      ) : (
        <>
          <Flex gap={20} style={{ fontSize: 12, marginBottom: 4 }} wrap>
            <span>
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  background: CPU_COLOR,
                  marginRight: 6,
                }}
              />
              CPU %
            </span>
            <span>
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  background: MEM_COLOR,
                  marginRight: 6,
                }}
              />
              内存 %
            </span>
            {data?.latest && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                最新：CPU {data.latest.cpu.toFixed(1)}% · 内存 {data.latest.mem.toFixed(1)}% ·
                样本 {data.total} 个
              </Text>
            )}
          </Flex>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
            aria-label="节点资源趋势（CPU 与内存使用率）"
          >
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line
                  x1={PL}
                  x2={W - PR}
                  y1={yOf(v)}
                  y2={yOf(v)}
                  stroke={gridColor}
                  strokeWidth={1}
                  strokeDasharray={v === 0 ? undefined : '4 4'}
                />
                <text x={PL - 8} y={yOf(v) + 4} textAnchor="end" fontSize={11} fill={textColor}>
                  {v}%
                </text>
              </g>
            ))}
            {xTicks.map((ts, i) => (
              <text
                key={i}
                x={xOf(ts)}
                y={H - 6}
                textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
                fontSize={11}
                fill={textColor}
              >
                {timeLabel(ts, spanMinutes)}
              </text>
            ))}
            {samples.length > 1 && (
              <>
                <path d={linePath('mem')} fill="none" stroke={MEM_COLOR} strokeWidth={1.8} strokeLinejoin="round" />
                <path d={linePath('cpu')} fill="none" stroke={CPU_COLOR} strokeWidth={1.8} strokeLinejoin="round" />
              </>
            )}
            {samples.length === 1 && (
              <>
                <circle cx={xOf(samples[0].t)} cy={yOf(samples[0].mem)} r={3} fill={MEM_COLOR} />
                <circle cx={xOf(samples[0].t)} cy={yOf(samples[0].cpu)} r={3} fill={CPU_COLOR} />
              </>
            )}
          </svg>
        </>
      )}
    </Card>
  );
}
