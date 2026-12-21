'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Flex,
  Input,
  InputNumber,
  Modal,
  Space,
  Switch,
  theme,
} from 'antd';
import { ClearOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';
import { normalizeLogText } from '@/lib/format';

type Props = {
  uuid: string;
  daemonId?: string;
  initialText: string;
};

export default function InstanceLogsTab({ uuid, daemonId, initialText }: Props) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [text, setText] = useState(normalizeLogText(initialText));
  const [loading, setLoading] = useState(false);
  const [tail, setTail] = useState<number>(1000);
  const [auto, setAuto] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [hitCount, setHitCount] = useState<number | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const loadTail = useCallback(async () => {
    setLoading(true);
    try {
      const result = await callIrix<string>('/api/instance/logs', {
        query: { uuid, daemonId, tail },
      });
      setText(normalizeLogText(typeof result === 'string' ? result : JSON.stringify(result, null, 2)));
      setHitCount(null);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [uuid, daemonId, tail, message]);

  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => {
      void loadTail();
    }, 5000);
    return () => clearInterval(timer);
  }, [auto, loadTail]);

  const search = async () => {
    if (!keyword.trim()) {
      void loadTail();
      return;
    }
    setLoading(true);
    try {
      const result = await callIrix<{ items?: string[]; total?: number }>(
        '/api/instance/logs/query',
        { query: { uuid, daemonId, keyword: keyword.trim(), maxLines: 500 } },
      );
      setText((result?.items ?? []).join('\n'));
      setHitCount(result?.total ?? 0);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  };

  const clearLogs = async () => {
    try {
      await callIrix('/api/instance/logs', { method: 'DELETE', query: { uuid, daemonId } });
      message.success('日志已清空');
      setText('');
      setClearOpen(false);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div>
      <Flex justify="space-between" gap={12} wrap style={{ marginBottom: 10 }}>
        <Space size={8} wrap>
          <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => void loadTail()}>
            拉取历史日志
          </Button>
          <span style={{ fontSize: 12, color: token.colorTextSecondary }}>尾部行数</span>
          <InputNumber
            size="small"
            min={0}
            max={20000}
            value={tail}
            onChange={(value) => setTail(Number(value ?? 0))}
            style={{ width: 92 }}
          />
          <Space size={6}>
            <Switch size="small" checked={auto} onChange={setAuto} />
            <span style={{ fontSize: 12, color: token.colorTextSecondary }}>每 5 秒刷新</span>
          </Space>
        </Space>

        <Space size={8} wrap>
          <Input
            size="small"
            allowClear
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            onPressEnter={() => void search()}
            placeholder="按关键词过滤"
            prefix={<SearchOutlined style={{ color: token.colorTextTertiary }} />}
            style={{ width: 200 }}
          />
          <Button size="small" onClick={() => void search()}>
            查询
          </Button>
          <Button size="small" danger icon={<ClearOutlined />} onClick={() => setClearOpen(true)}>
            清空日志
          </Button>
        </Space>
      </Flex>

      {hitCount !== null && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 8 }}
          message={`关键词命中 ${hitCount} 行（最多展示 500 行）`}
        />
      )}

      <pre
        style={{
          margin: 0,
          padding: 14,
          minHeight: 200,
          maxHeight: 420,
          overflow: 'auto',
          borderRadius: 10,
          fontSize: 12,
          lineHeight: 1.6,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          background: '#0b0b0f',
          color: '#d7d7e0',
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        {text || '（暂无历史日志）'}
      </pre>

      <Modal
        title="清空实例日志"
        open={clearOpen}
        onCancel={() => setClearOpen(false)}
        onOk={() => void clearLogs()}
        okText="清空"
        okButtonProps={{ danger: true }}
        cancelText="取消"
      >
        将删除该实例已落盘的日志文件，进程内环形缓冲不受影响。
      </Modal>
    </div>
  );
}
