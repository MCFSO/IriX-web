'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { App, Button, Flex, Input, Space, Switch, Tag, theme } from 'antd';
import { ApiOutlined, ReloadOutlined, SendOutlined } from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';
import { normalizeLogText } from '@/lib/format';

type ConsoleTerminalProps = {
  uuid: string;
  daemonId?: string;
  initialLog: string;
  running: boolean;
};

type ConsoleMode = 'connecting' | 'live' | 'polling';

const MAX_LINES = 800;
const HEARTBEAT_MS = 25_000;
const POLL_MS = 5000;

/** 去掉 ANSI 转义与 \r，避免 <pre> 里出现乱码 */
function stripAnsi(text: string): string {
  return text
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function pushLine(prev: string, line: string): string {
  const next = prev ? `${prev}\n${line}` : line;
  const lines = next.split('\n');
  return lines.length > MAX_LINES ? lines.slice(-MAX_LINES).join('\n') : next;
}

export default function ConsoleTerminal({
  uuid,
  daemonId,
  initialLog,
  running,
}: ConsoleTerminalProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [text, setText] = useState(normalizeLogText(stripAnsi(initialLog)));
  const [mode, setMode] = useState<ConsoleMode>('connecting');
  const [note, setNote] = useState('');
  const [auto, setAuto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [command, setCommand] = useState('');
  const [sending, setSending] = useState(false);
  const [reconnectKey, setReconnectKey] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // 轮询兜底 / 手动刷新
  const refreshByPolling = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callIrix<string>('/api/protected_instance/outputlog', {
        query: { uuid, daemonId, size: 64 },
      });
      setText(normalizeLogText(stripAnsi(typeof result === 'string' ? result : '')));
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [uuid, daemonId, message]);

  // WebSocket 实时通道；失败自动降级到轮询
  useEffect(() => {
    let cancelled = false;
    let socket: WebSocket | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const cleanup = () => {
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        try {
          socket.close();
        } catch {
          /* ignore */
        }
        socket = null;
      }
      socketRef.current = null;
    };

    const fallback = (reason: string) => {
      if (cancelled) return;
      cleanup();
      setMode('polling');
      setNote(reason);
    };

    (async () => {
      try {
        const response = await fetch(
          `/api/console/ticket?uuid=${encodeURIComponent(uuid)}${
            daemonId ? `&daemonId=${encodeURIComponent(daemonId)}` : ''
          }`,
          { cache: 'no-store' },
        );
        const payload = (await response.json().catch(() => null)) as
          | { status?: number; data?: unknown }
          | null;
        if (!response.ok || payload?.status !== 200) {
          fallback(
            typeof payload?.data === 'string' ? payload.data : '实时通道不可用，已回退轮询',
          );
          return;
        }
        const wsUrl = (payload.data as { wsUrl?: string } | undefined)?.wsUrl;
        if (!wsUrl) {
          fallback('未拿到 WS 地址，已回退轮询');
          return;
        }
        if (cancelled) return;

        socket = new WebSocket(wsUrl);
        socketRef.current = socket;

        socket.onopen = () => {
          if (cancelled) return;
          setMode('live');
          setNote('WebSocket 已连接');
          heartbeat = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) socket.send('ping');
          }, HEARTBEAT_MS);
        };

        socket.onmessage = (event) => {
          if (typeof event.data !== 'string') return;
          const line = stripAnsi(event.data);
          if (!line.trim()) return;
          setText((prev) => pushLine(prev, line));
        };

        socket.onerror = () => {
          /* onclose 会紧接着触发，统一在那里降级 */
        };

        socket.onclose = (event) => {
          if (cancelled) return;
          fallback(
            event.reason
              ? `实时通道已断开（${event.reason}），已回退轮询`
              : '实时通道已断开，已回退轮询',
          );
        };
      } catch (error) {
        fallback(
          `建立实时通道失败：${error instanceof Error ? error.message : String(error)}，已回退轮询`,
        );
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [uuid, daemonId, reconnectKey]);

  // 轮询模式下按开关自动刷新
  useEffect(() => {
    if (mode !== 'polling' || !auto) return;
    const timer = setInterval(() => {
      void (async () => {
        try {
          const result = await callIrix<string>('/api/protected_instance/outputlog', {
            query: { uuid, daemonId, size: 64 },
          });
          setText(normalizeLogText(stripAnsi(typeof result === 'string' ? result : '')));
        } catch {
          /* 轮询失败静默，等下次 */
        }
      })();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [mode, auto, uuid, daemonId]);

  // 新内容自动滚到底部
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [text]);

  const sendCommand = async () => {
    const value = command.trim();
    if (!value) return;
    setSending(true);
    try {
      const socket = socketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(value);
        setText((prev) => pushLine(prev, `> ${value}`));
        setCommand('');
      } else {
        await callIrix('/api/protected_instance/command', {
          query: { uuid, daemonId, command: value },
        });
        message.success('命令已下发');
        setCommand('');
        if (mode === 'polling') void refreshByPolling();
      }
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  };

  const modeMeta: Record<ConsoleMode, { color: string; label: string }> = {
    connecting: { color: 'processing', label: '连接中' },
    live: { color: 'success', label: '实时 · WebSocket' },
    polling: { color: 'warning', label: '轮询 · outputlog' },
  };
  const meta = modeMeta[mode];

  return (
    <div>
      <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 10 }}>
        <Space size={8} wrap>
          <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
            <ApiOutlined /> {meta.label}
          </Tag>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => {
              setMode('connecting');
              setNote('');
              setReconnectKey((prev) => prev + 1);
            }}
          >
            重连
          </Button>
          {mode === 'polling' && (
            <>
              <Button size="small" loading={loading} onClick={() => void refreshByPolling()}>
                刷新
              </Button>
              <Space size={6}>
                <Switch size="small" checked={auto} onChange={setAuto} />
                <span style={{ fontSize: 12, color: token.colorTextSecondary }}>
                  每 5 秒自动刷新
                </span>
              </Space>
            </>
          )}
        </Space>
        <span style={{ fontSize: 12, color: token.colorTextTertiary }}>
          {note || (running ? '实例运行中，输出为当前进程实时输出' : '实例未运行，命令不可下发')}
        </span>
      </Flex>

      <pre
        style={{
          margin: 0,
          padding: 14,
          minHeight: 260,
          maxHeight: 460,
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
        {text || '（暂无输出）'}
        <div ref={bottomRef} />
      </pre>

      <Space.Compact style={{ width: '100%', marginTop: 10 }}>
        <Input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onPressEnter={() => void sendCommand()}
          placeholder={running ? '向实例发送命令，例如 say hello' : '实例未运行，无法发送命令'}
          disabled={!running}
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          loading={sending}
          disabled={!running}
          onClick={() => void sendCommand()}
        >
          发送
        </Button>
      </Space.Compact>
    </div>
  );
}

