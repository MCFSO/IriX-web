'use client';

import { Tag } from 'antd';

/**
 * IriX-Node 的状态码（cmd/irix-node/daemon.go）：
 *   0 = 已停止，1 = 停止中，2 = 启动中，3 = 运行中
 * 与 MCSManager 的 0/1/2/3 语义不同，别混用。
 */
const STATUS_META: Record<number, { label: string; color: string }> = {
  0: { label: '已停止', color: 'default' },
  1: { label: '停止中', color: 'warning' },
  2: { label: '启动中', color: 'processing' },
  3: { label: '运行中', color: 'success' },
};

export const RUNNING_STATUS = new Set([2, 3]);

export function isRunning(status?: number): boolean {
  return typeof status === 'number' && RUNNING_STATUS.has(status);
}

export default function StatusTag({ status }: { status?: number }) {
  const meta =
    typeof status === 'number' && STATUS_META[status]
      ? STATUS_META[status]
      : { label: typeof status === 'number' ? `状态 ${status}` : '未知', color: 'default' };

  return (
    <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
      {meta.label}
    </Tag>
  );
}
