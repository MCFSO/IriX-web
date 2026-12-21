'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Button, Flex, Space, Switch, theme } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';
import { normalizeLogText } from '@/lib/format';

type LogPanelProps = {
  /** BFF 之后的端点路径，例如 /api/protected_instance/outputlog */
  endpoint: string;
  query?: Record<string, string | number | undefined | null>;
  initialText?: string;
  /** 自动刷新间隔，0 表示默认关闭 */
  autoMs?: number;
  height?: number;
  emptyText?: string;
  /** 右侧附加操作（例如清空日志按钮） */
  extra?: React.ReactNode;
  hint?: string;
};

function toText(value: unknown): string {
  if (typeof value === 'string') return normalizeLogText(value);
  if (value === null || value === undefined) return '';
  return JSON.stringify(value, null, 2);
}

export default function LogPanel({
  endpoint,
  query,
  initialText = '',
  autoMs = 0,
  height = 300,
  emptyText = '（暂无内容）',
  extra,
  hint,
}: LogPanelProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [text, setText] = useState(initialText);
  const [loading, setLoading] = useState(false);
  const [auto, setAuto] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // query 对象每次渲染都是新引用，序列化成字符串做依赖
  const queryKey = JSON.stringify(query ?? {});

  // 挂载 / 端点或参数变化时自动拉一次（用 promise 订阅，不在 effect 体里同步 setState）
  useEffect(() => {
    let cancelled = false;
    callIrix<unknown>(endpoint, { query: JSON.parse(queryKey) as Record<string, string> })
      .then((result) => {
        if (!cancelled) setText(toText(result));
      })
      .catch((error: unknown) => {
        if (!cancelled) message.error(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [endpoint, queryKey, message]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callIrix<unknown>(endpoint, {
        query: JSON.parse(queryKey) as Record<string, string>,
      });
      setText(toText(result));
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [endpoint, queryKey, message]);

  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => {
      void refresh();
    }, autoMs || 5000);
    return () => clearInterval(timer);
  }, [auto, refresh, autoMs]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [text]);

  return (
    <div>
      <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 10 }}>
        <Space size={8} wrap>
          <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => void refresh()}>
            刷新
          </Button>
          <Space size={6}>
            <Switch size="small" checked={auto} onChange={setAuto} />
            <span style={{ fontSize: 12, color: token.colorTextSecondary }}>
              每 {Math.round((autoMs || 5000) / 1000)} 秒自动刷新
            </span>
          </Space>
          {hint && (
            <span style={{ fontSize: 12, color: token.colorTextTertiary }}>{hint}</span>
          )}
        </Space>
        {extra}
      </Flex>

      <pre
        style={{
          margin: 0,
          padding: 14,
          minHeight: 120,
          maxHeight: height,
          overflow: 'auto',
          borderRadius: 10,
          fontSize: 12,
          lineHeight: 1.65,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          background: '#0b0b0f',
          color: '#d7d7e0',
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        {text || emptyText}
        <div ref={bottomRef} />
      </pre>
    </div>
  );
}
