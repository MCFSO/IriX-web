'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Flex,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { TableProps } from 'antd';
import { DownloadOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { callIrix } from '@/lib/irix/browser';
import { formatTimestamp } from '@/lib/format';
import type {
  IrixActionAuditCatalog,
  IrixActionAuditList,
  IrixActionAuditRecord,
} from '@/lib/irix/types';

const { Text } = Typography;
const { RangePicker } = DatePicker;

type Filters = {
  keyword: string;
  event: string;
  username: string;
  target: string;
  ip: string;
  category: string;
  result: string;
  risk: string;
  from?: number;
  to?: number;
};

const EMPTY_FILTERS: Filters = {
  keyword: '',
  event: '',
  username: '',
  target: '',
  ip: '',
  category: '',
  result: '',
  risk: '',
};

const RISK_LABEL: Record<string, string> = { low: '低', medium: '中', high: '高' };
const RISK_COLOR: Record<string, string> = { low: 'default', medium: 'gold', high: 'red' };
const RESULT_LABEL: Record<string, string> = { ok: '成功', fail: '失败', requested: '已请求' };
const RESULT_COLOR: Record<string, string> = { ok: 'success', fail: 'error', requested: 'processing' };

function loadingLabel(catalog: IrixActionAuditCatalog | null, value: string, fallback: string): string {
  const hit = catalog?.[value === 'result' ? 'results' : 'risks']?.find((item) => item.value === value);
  return hit?.label ?? fallback;
}

/**
 * 前端动作审计（仅管理后端 backend 模式提供）。
 *
 * 首次 tail=200 拉最近记录，之后每 5 秒用 afterSeq 游标增量拉取；
 * 数据来自 GET /api/audit/actions（管理员会话；节点模式该接口不存在 → 显示提示）。
 * 事件名/分类/风险由服务端按事件目录补齐，客户端只负责展示与筛选。
 */
export default function ActionAuditPanel() {
  const [items, setItems] = useState<IrixActionAuditRecord[]>([]);
  const [catalog, setCatalog] = useState<IrixActionAuditCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [detailRecord, setDetailRecord] = useState<IrixActionAuditRecord | null>(null);
  const cursorRef = useRef(0);
  const busyRef = useRef(false);

  const buildQuery = useCallback(
    (filters: Filters, extra: Record<string, string | number>) => {
      const query: Record<string, string | number> = { ...extra };
      const put = (key: string, value?: string) => {
        if (value && value.trim()) query[key] = value.trim();
      };
      put('q', filters.keyword);
      put('event', filters.event);
      put('username', filters.username);
      put('target', filters.target);
      put('ip', filters.ip);
      put('category', filters.category);
      put('result', filters.result);
      put('risk', filters.risk);
      if (filters.from) query.from = filters.from;
      if (filters.to) query.to = filters.to;
      return query;
    },
    [],
  );

  const reload = useCallback(
    async (filters: Filters) => {
      busyRef.current = true;
      setLoading(true);
      try {
        const data = await callIrix<IrixActionAuditList>('/api/audit/actions', {
          query: buildQuery(filters, { tail: 200 }),
        });
        setEnabled(data.enabled !== false);
        setItems([...data.items].sort((a, b) => a.seq - b.seq));
        cursorRef.current = data.nextSeq ?? data.maxSeq ?? 0;
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        busyRef.current = false;
        setLoading(false);
      }
    },
    [buildQuery],
  );

  const poll = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const data = await callIrix<IrixActionAuditList>('/api/audit/actions', {
        query: buildQuery(applied, { afterSeq: cursorRef.current, limit: 200 }),
      });
      setEnabled(data.enabled !== false);
      if (data.items.length > 0) {
        setItems((prev) => {
          const seen = new Set(prev.map((item) => item.seq));
          const merged = [...prev, ...data.items.filter((item) => !seen.has(item.seq))];
          merged.sort((a, b) => a.seq - b.seq);
          return merged.slice(-500);
        });
      }
      cursorRef.current = data.nextSeq ?? cursorRef.current;
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      busyRef.current = false;
    }
  }, [applied, buildQuery]);

  // 首次加载 + 加载事件目录（筛选下拉用）
  useEffect(() => {
    const timer = setTimeout(() => {
      void reload(EMPTY_FILTERS);
      callIrix<IrixActionAuditCatalog>('/api/audit/actions/catalog')
        .then((value) => setCatalog(value))
        .catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [reload]);

  // 应用过滤条件后重新加载
  useEffect(() => {
    if (applied === EMPTY_FILTERS) return undefined;
    const timer = setTimeout(() => {
      void reload(applied);
    }, 0);
    return () => clearTimeout(timer);
  }, [applied, reload]);

  useEffect(() => {
    const timer = setInterval(() => {
      void poll();
    }, 5000);
    return () => clearInterval(timer);
  }, [poll]);

  const categoryOptions = useMemo(
    () => [
      { value: '', label: '全部分类' },
      ...(catalog?.categories ?? []).map((value) => ({ value, label: value })),
    ],
    [catalog],
  );

  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const csv = await callIrix<string>('/api/audit/actions', {
        query: buildQuery(applied, { format: 'csv', tail: 5000 }),
      });
      if (!csv) {
        setError('没有可导出的动作审计记录');
        return;
      }
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `irix-actions-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }, [applied, buildQuery]);

  const columns: TableProps<IrixActionAuditRecord>['columns'] = [
    {
      title: '时间',
      dataIndex: 'receivedAt',
      width: 168,
      render: (value?: number, record?: IrixActionAuditRecord) => (
        <span title={record?.time ? `事件时间 ${formatTimestamp(record.time)}` : undefined}>
          {formatTimestamp(value)}
        </span>
      ),
    },
    {
      title: '事件',
      dataIndex: 'event',
      width: 180,
      render: (value?: string, record?: IrixActionAuditRecord) => (
        <span title={record?.action}>{value || record?.action || '—'}</span>
      ),
    },
    {
      title: '事件代码',
      dataIndex: 'action',
      width: 170,
      render: (value?: string) => (
        <Text code style={{ fontSize: 12 }}>
          {value || '—'}
        </Text>
      ),
    },
    {
      title: '操作者',
      dataIndex: 'username',
      width: 150,
      render: (value?: string, record?: IrixActionAuditRecord) => (
        <Space size={4}>
          <span>{value || '—'}</span>
          {record?.isAdmin && (
            <Tag color="purple" style={{ marginInlineEnd: 0 }}>
              管理员
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '结果',
      dataIndex: 'result',
      width: 84,
      render: (value?: string) => (
        <Tag color={RESULT_COLOR[value ?? ''] ?? 'default'} style={{ marginInlineEnd: 0 }}>
          {RESULT_LABEL[value ?? ''] ?? value ?? '—'}
        </Tag>
      ),
    },
    {
      title: '风险',
      dataIndex: 'risk',
      width: 70,
      render: (value?: string) => (
        <Tag color={RISK_COLOR[value ?? ''] ?? 'default'} style={{ marginInlineEnd: 0 }}>
          {RISK_LABEL[value ?? ''] ?? value ?? '—'}
        </Tag>
      ),
    },
    {
      title: '分类',
      dataIndex: 'category',
      width: 88,
      render: (value?: string) => value || '—',
    },
    {
      title: '目标',
      dataIndex: 'target',
      width: 160,
      ellipsis: true,
      render: (value?: string) => value || '—',
    },
    {
      title: '操作内容/路径',
      dataIndex: 'content',
      width: 200,
      ellipsis: true,
      render: (value?: string) => value || '—',
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      width: 122,
    },
    {
      title: '详情',
      key: 'detail',
      width: 76,
      fixed: 'right',
      render: (_: unknown, record: IrixActionAuditRecord) => (
        <Button type="link" size="small" onClick={() => setDetailRecord(record)}>
          查看
        </Button>
      ),
    },
  ];

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="动作审计只在管理后端（backend 模式）可用"
        description="面板在用户完成业务动作（含浏览文件目录等只读动作）后自动上报，成功、失败与已请求都记；这里展示最近 500 条并每 5 秒增量刷新，可按事件/操作者/目标/分类/结果/风险/时间筛选并导出 CSV。节点（daemon）模式不提供该功能。"
      />
      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="读取动作审计失败"
          description={error}
        />
      )}
      {!enabled && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="管理后端未开启动作审计"
          description="请在后端配置中设置 actionLog: true（或命令行 -action-log=true）后重启。"
        />
      )}

      <Flex gap={8} wrap align="center" style={{ marginBottom: 12 }}>
        <Input
          allowClear
          style={{ width: 190 }}
          placeholder="搜索动作、事件、路径、详情"
          value={draft.keyword}
          onChange={(event) => setDraft((prev) => ({ ...prev, keyword: event.target.value }))}
          onPressEnter={() => setApplied({ ...draft })}
        />
        <Input
          allowClear
          style={{ width: 190 }}
          placeholder="事件代码 / 中文名称"
          value={draft.event}
          onChange={(event) => setDraft((prev) => ({ ...prev, event: event.target.value }))}
          onPressEnter={() => setApplied({ ...draft })}
        />
        <Input
          allowClear
          style={{ width: 130 }}
          placeholder="操作者"
          value={draft.username}
          onChange={(event) => setDraft((prev) => ({ ...prev, username: event.target.value }))}
          onPressEnter={() => setApplied({ ...draft })}
        />
        <Input
          allowClear
          style={{ width: 150 }}
          placeholder="目标"
          value={draft.target}
          onChange={(event) => setDraft((prev) => ({ ...prev, target: event.target.value }))}
          onPressEnter={() => setApplied({ ...draft })}
        />
        <Input
          allowClear
          style={{ width: 130 }}
          placeholder="来源 IP"
          value={draft.ip}
          onChange={(event) => setDraft((prev) => ({ ...prev, ip: event.target.value }))}
          onPressEnter={() => setApplied({ ...draft })}
        />
        <Select
          style={{ width: 118 }}
          value={draft.category}
          options={categoryOptions}
          onChange={(value: string) => setDraft((prev) => ({ ...prev, category: value }))}
        />
        <Select
          style={{ width: 108 }}
          value={draft.result}
          onChange={(value: string) => setDraft((prev) => ({ ...prev, result: value }))}
          options={[
            { value: '', label: '全部结果' },
            { value: 'ok', label: loadingLabel(catalog, 'result', '成功') },
            { value: 'fail', label: loadingLabel(catalog, 'result', '失败') },
            { value: 'requested', label: loadingLabel(catalog, 'result', '已请求') },
          ]}
        />
        <Select
          style={{ width: 108 }}
          value={draft.risk}
          onChange={(value: string) => setDraft((prev) => ({ ...prev, risk: value }))}
          options={[
            { value: '', label: '全部风险' },
            { value: 'low', label: '低风险' },
            { value: 'medium', label: '中风险' },
            { value: 'high', label: '高风险' },
          ]}
        />
        <RangePicker
          showTime
          allowEmpty={[true, true]}
          style={{ width: 360 }}
          onChange={(range: null | [Dayjs | null, Dayjs | null]) => {
            const from = range?.[0]?.valueOf();
            const to = range?.[1]?.valueOf();
            setDraft((prev) => ({ ...prev, from, to }));
          }}
        />
        <Button
          type="primary"
          icon={<SearchOutlined />}
          loading={loading}
          onClick={() => setApplied({ ...draft })}
        >
          查询
        </Button>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            setDraft(EMPTY_FILTERS);
            setApplied({ ...EMPTY_FILTERS });
            void reload(EMPTY_FILTERS);
          }}
        >
          重置
        </Button>
        <Button icon={<DownloadOutlined />} loading={exporting} onClick={() => void exportCsv()}>
          导出 CSV
        </Button>
        <Text type="secondary" style={{ fontSize: 12 }}>
          当前展示 {items.length} 条
        </Text>
      </Flex>

      <Table<IrixActionAuditRecord>
        rowKey={(record) => record.id || String(record.seq)}
        size="small"
        loading={loading}
        columns={columns}
        dataSource={items}
        pagination={{ pageSize: 50, showSizeChanger: false, showTotal: (total) => `共 ${total} 条` }}
        scroll={{ x: 1650 }}
      />

      <Modal
        title="动作审计详情"
        open={detailRecord !== null}
        onCancel={() => setDetailRecord(null)}
        footer={<Button onClick={() => setDetailRecord(null)}>关闭</Button>}
        width={760}
        destroyOnHidden
      >
        {detailRecord && (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="序号">{detailRecord.seq}</Descriptions.Item>
            <Descriptions.Item label="记录 ID">{detailRecord.id}</Descriptions.Item>
            <Descriptions.Item label="时间">
              {formatTimestamp(detailRecord.receivedAt)}（事件时间 {formatTimestamp(detailRecord.time)}）
            </Descriptions.Item>
            <Descriptions.Item label="事件">{detailRecord.event}</Descriptions.Item>
            <Descriptions.Item label="事件代码">{detailRecord.action}</Descriptions.Item>
            <Descriptions.Item label="分类 / 风险">
              {detailRecord.category} / {RISK_LABEL[detailRecord.risk] ?? detailRecord.risk}
            </Descriptions.Item>
            <Descriptions.Item label="操作者">
              {detailRecord.username}
              {detailRecord.isAdmin ? '（管理员）' : ''}
            </Descriptions.Item>
            <Descriptions.Item label="来源 IP">{detailRecord.ip || '—'}</Descriptions.Item>
            <Descriptions.Item label="结果">
              {RESULT_LABEL[detailRecord.result] ?? detailRecord.result}
            </Descriptions.Item>
            <Descriptions.Item label="目标">{detailRecord.target || '—'}</Descriptions.Item>
            <Descriptions.Item label="操作内容/路径">{detailRecord.content || '—'}</Descriptions.Item>
            <Descriptions.Item label="详情">{detailRecord.detail || '—'}</Descriptions.Item>
            <Descriptions.Item label="来源页面">{detailRecord.page || '—'}</Descriptions.Item>
            <Descriptions.Item label="耗时">
              {detailRecord.durationMs ? `${detailRecord.durationMs} ms` : '—'}
            </Descriptions.Item>
            <Descriptions.Item label="附加数据">
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}>
                {detailRecord.meta ? JSON.stringify(detailRecord.meta, null, 2) : '—'}
              </pre>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </div>
  );
}
