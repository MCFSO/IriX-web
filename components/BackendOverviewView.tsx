'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Flex,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import {
  CloudServerOutlined,
  DashboardOutlined,
  PartitionOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import StatusTag, { isRunning } from '@/components/StatusTag';
import HostTrendChart from '@/components/HostTrendChart';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp, formatUptime, maskBaseUrl } from '@/lib/format';
import type {
  IrixBackendDaemon,
  IrixBackendDaemonTrend,
  IrixBackendOverview,
  IrixHostMetrics,
  IrixInstanceDetail,
} from '@/lib/irix/types';

const { Text } = Typography;

type Props = {
  baseUrl: string;
  overview?: IrixBackendOverview | null;
  daemons: IrixBackendDaemon[];
  instances: IrixInstanceDetail[];
  /** SSR 预取的默认节点资源趋势（可空） */
  initialDaemonId?: string;
  initialTrend?: IrixHostMetrics | null;
  errors: string[];
};

function pct(value?: number | null): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.round(value * 1000) / 10;
}

/**
 * 概览页（管理后端 backend 模式）。
 *
 * 前端只连管理后端；节点状态 / 资源 / 信息来自后端聚合的 `GET /api/backend/daemons`，
 * 节点资源趋势来自 `GET /api/backend/daemons/{id}/trend`（后端再代理到节点的 /api/host/metrics）。
 */
export default function BackendOverviewView({
  baseUrl,
  overview,
  daemons,
  instances,
  initialDaemonId,
  initialTrend,
  errors,
}: Props) {
  const router = useRouter();
  const { token } = theme.useToken();
  const defaultId = useMemo(
    () => initialDaemonId || daemons.find((d) => d.online)?.id || daemons[0]?.id || '',
    [daemons, initialDaemonId],
  );
  const [selectedId, setSelectedId] = useState(defaultId);
  const selected = daemons.find((d) => d.id === selectedId) ?? daemons[0] ?? null;
  const currentId = selected?.id ?? '';

  const fetcher = useCallback(
    async (minutes: number): Promise<IrixHostMetrics> => {
      const result = await callIrix<IrixBackendDaemonTrend>(
        `/api/backend/daemons/${encodeURIComponent(currentId)}/trend`,
        { query: { minutes } },
      );
      return result.trend;
    },
    [currentId],
  );

  const onlineCount = daemons.filter((d) => d.online).length;
  const runningCount = instances.filter((item) => isRunning(item.status)).length;
  const cpu = pct(selected?.cpuUsage);
  const mem = pct(selected?.memUsage);
  const disk = pct(selected?.diskUsage);
  const daemonInstances = instances.filter(
    (item) => !currentId || item.daemonId === currentId,
  );

  const instanceColumns: TableProps<IrixInstanceDetail>['columns'] = [
    {
      title: '实例',
      dataIndex: ['config', 'nickname'],
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <Link
            href={`/instances/${record.instanceUuid}${
              record.daemonId ? `?daemonId=${encodeURIComponent(record.daemonId)}` : ''
            }`}
          >
            <span style={{ fontWeight: 550 }}>{record.config?.nickname || record.instanceUuid}</span>
          </Link>
          <div style={{ fontSize: 12, color: token.colorTextTertiary }}>
            {record.config?.type || '未知类型'}
          </div>
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (status?: number) => <StatusTag status={status} />,
    },
    {
      title: '节点',
      key: 'daemon',
      width: 180,
      render: (_: unknown, record) => (
        <span style={{ fontSize: 12 }}>{record.daemonName || record.daemonId || '—'}</span>
      ),
    },
    {
      title: '工作目录',
      dataIndex: ['config', 'cwd'],
      ellipsis: true,
      render: (value?: string) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value || '—'}</span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="节点概览"
        description={`管理后端 ${maskBaseUrl(baseUrl)} · 前端只连后端，节点由后端连接（已登记 ${daemons.length} 台）`}
        extra={
          <Space wrap>
            <Tag color="processing" style={{ marginInlineEnd: 0 }}>
              <ThunderboltOutlined /> {overview?.version ? `后端 v${overview.version}` : '管理后端'}
            </Tag>
            <Tag color={onlineCount > 0 ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
              在线节点 {onlineCount} / {daemons.length}
            </Tag>
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      {errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="部分数据获取失败"
          description={errors.join('；')}
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            title="节点总数"
            value={daemons.length}
            hint={`在线 ${onlineCount} 台`}
            icon={<PartitionOutlined />}
            accent="#4f46e5"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            title="实例总数"
            value={overview?.daemons?.instances ?? instances.length}
            hint={`运行中 ${runningCount} 个`}
            icon={<CloudServerOutlined />}
            accent="#06b6d4"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            title="当前节点 CPU"
            value={selected?.cpuUsage !== undefined ? cpu : '—'}
            suffix={selected?.cpuUsage !== undefined ? '%' : undefined}
            hint={selected?.hostname || selected?.name || undefined}
            icon={<DashboardOutlined />}
            accent="#8b5cf6"
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            title="当前节点内存"
            value={selected?.memUsage !== undefined ? mem : '—'}
            suffix={selected?.memUsage !== undefined ? '%' : undefined}
            hint={
              selected?.totalMemory !== undefined
                ? `${formatBytes(selected.freeMemory)} 可用 / ${formatBytes(selected.totalMemory)}`
                : undefined
            }
            icon={<CloudServerOutlined />}
            accent="#f59e0b"
          />
        </Col>
      </Row>

      {daemons.length === 0 ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <span>
                还没有登记 Daemon。请到 <Link href="/cluster">集群 → 管理后端</Link> 用配对码登记节点。
              </span>
            }
          />
        </Card>
      ) : (
        <>
          <Card
            title="节点概览"
            extra={
              <Space wrap>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  选择节点
                </Text>
                <Select
                  style={{ width: 340 }}
                  value={currentId}
                  onChange={(value: string) => setSelectedId(value)}
                  options={daemons.map((daemon) => ({
                    value: daemon.id ?? '',
                    label: `${daemon.name || daemon.hostname || daemon.id} · ${daemon.address ?? ''}${
                      daemon.online ? '' : '（离线）'
                    }`,
                  }))}
                />
                <Tag color={selected?.online ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
                  {selected?.online ? '在线' : '离线'}
                </Tag>
              </Space>
            }
          >
            <Row gutter={[16, 16]}>
              <Col xs={24} xl={8}>
                <Card size="small" title="节点状态" style={{ height: '100%' }}>
                  <Descriptions column={1} size="small" colon={false}>
                    <Descriptions.Item label="名称">
                      {selected?.hostname || selected?.name || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="平台">
                      {[selected?.platform, selected?.platformName].filter(Boolean).join(' / ') || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="系统版本">{selected?.kernel || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Daemon 版本">
                      {selected?.nodeVersion || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="运行时长">
                      {selected?.uptime !== undefined ? formatUptime(selected.uptime) : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="地址">{selected?.address || '—'}</Descriptions.Item>
                  </Descriptions>
                </Card>
              </Col>
              <Col xs={24} xl={8}>
                <Card size="small" title="节点资源" style={{ height: '100%' }}>
                  <Row gutter={8} style={{ textAlign: 'center' }}>
                    <Col span={12}>
                      <Progress
                        type="dashboard"
                        size={110}
                        percent={cpu}
                        strokeColor="#4f46e5"
                        trailColor={token.colorFillSecondary}
                        format={(value) => `${value}%`}
                      />
                      <div style={{ fontSize: 12, color: token.colorTextSecondary, marginTop: 4 }}>
                        处理器使用率
                      </div>
                    </Col>
                    <Col span={12}>
                      <Progress
                        type="dashboard"
                        size={110}
                        percent={mem}
                        strokeColor="#22c55e"
                        trailColor={token.colorFillSecondary}
                        format={(value) => `${value}%`}
                      />
                      <div style={{ fontSize: 12, color: token.colorTextSecondary, marginTop: 4 }}>
                        内存使用率
                      </div>
                    </Col>
                  </Row>
                  <Flex justify="space-between" wrap gap={8} style={{ fontSize: 12, marginTop: 12 }}>
                    <span>
                      可用内存 <b>{formatBytes(selected?.freeMemory)}</b>
                    </span>
                    <span>
                      运行实例{' '}
                      <b>
                        {selected?.running ?? 0} / {selected?.instances ?? 0}
                      </b>
                    </span>
                  </Flex>
                  <Flex justify="space-between" wrap gap={8} style={{ fontSize: 12, marginTop: 8 }}>
                    <span>
                      磁盘 <b>{selected?.diskUsage !== undefined ? `${disk}%` : '—'}</b>
                    </span>
                    <span>
                      网络 ↓ {formatBytes(selected?.netDownload)}/s · ↑ {formatBytes(selected?.netUpload)}/s
                    </span>
                  </Flex>
                </Card>
              </Col>
              <Col xs={24} xl={8}>
                <Card size="small" title="节点信息" style={{ height: '100%' }}>
                  <Descriptions column={1} size="small" colon={false}>
                    <Descriptions.Item label="节点标识">
                      <Text copyable={{ text: selected?.id ?? '' }} style={{ fontSize: 12 }}>
                        {selected?.id || '—'}
                      </Text>
                    </Descriptions.Item>
                    <Descriptions.Item label="总内存">
                      {formatBytes(selected?.totalMemory)}
                    </Descriptions.Item>
                    <Descriptions.Item label="磁盘">
                      {selected?.diskTotal !== undefined
                        ? `${formatBytes(selected?.diskUsed)} / ${formatBytes(selected?.diskTotal)}`
                        : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="上次在线">
                      {formatTimestamp(selected?.lastSeenAt)}
                    </Descriptions.Item>
                    {selected?.lastError && (
                      <Descriptions.Item label="最近错误">
                        <Text type="danger" style={{ fontSize: 12 }}>
                          {selected.lastError}
                        </Text>
                      </Descriptions.Item>
                    )}
                  </Descriptions>
                </Card>
              </Col>
            </Row>
          </Card>

          <div style={{ marginTop: 16 }}>
            <HostTrendChart
              key={currentId}
              initial={currentId === initialDaemonId ? (initialTrend ?? null) : null}
              fetcher={fetcher}
            />
          </div>

          <Card
            style={{ marginTop: 16 }}
            title={`实例（${daemonInstances.length}）`}
            extra={
              <Link href="/instances">
                <Button size="small" type="primary">
                  管理实例 / 创建实例
                </Button>
              </Link>
            }
          >
            <Table<IrixInstanceDetail>
              rowKey="instanceUuid"
              size="small"
              columns={instanceColumns}
              dataSource={daemonInstances}
              pagination={false}
              scroll={{ x: 'max-content' }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="该节点还没有实例，可到「实例」页创建"
                  />
                ),
              }}
            />
          </Card>
        </>
      )}
    </>
  );
}
