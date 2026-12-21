'use client';

import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Popconfirm,
  Table,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import { LockOutlined, ReloadOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp, formatUptime } from '@/lib/format';
import type {
  IrixBackendDaemon,
  IrixBackendOverview,
  IrixClusterStatus,
  IrixPeer,
  IrixSyncEntry,
  IrixVaultStatus,
} from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type Props = {
  cluster?: IrixClusterStatus | null;
  peers: IrixPeer[];
  files: IrixSyncEntry[];
  filesPath?: string;
  backend?: IrixBackendOverview | null;
  daemons: IrixBackendDaemon[];
  vault?: IrixVaultStatus | null;
  errors: string[];
  /** 管理后端（backend）模式：只展示「管理后端」页签，隐藏节点域的集群/同步区/保险库页签 */
  backendMode?: boolean;
};

export default function ClusterView({
  cluster,
  peers,
  files,
  filesPath,
  backend,
  daemons,
  vault,
  errors,
  backendMode = false,
}: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const peerColumns: TableProps<IrixPeer>['columns'] = [
    { title: '节点 ID', dataIndex: 'id' },
    {
      title: '地址',
      dataIndex: 'address',
      render: (value?: string) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value ?? '—'}</span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'available',
      width: 100,
      render: (value?: boolean) => (
        <Tag color={value === false ? 'error' : 'success'} style={{ marginInlineEnd: 0 }}>
          {value === false ? '离线' : '在线'}
        </Tag>
      ),
    },
  ];

  const daemonColumns: TableProps<IrixBackendDaemon>['columns'] = [
    {
      title: 'Daemon',
      dataIndex: 'name',
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <div style={{ fontWeight: 550 }}>{record.name || record.id}</div>
          <div style={{ fontSize: 12, color: token.colorTextTertiary }}>{record.address}</div>
        </div>
      ),
    },
    {
      title: '在线',
      dataIndex: 'online',
      width: 90,
      render: (value?: boolean) => (
        <Tag color={value ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
          {value ? '在线' : '离线'}
        </Tag>
      ),
    },
    { title: '版本', dataIndex: 'nodeVersion', width: 110 },
    {
      title: '平台 / 系统版本',
      key: 'system',
      width: 220,
      render: (_: unknown, record) => (
        <span style={{ fontSize: 12 }}>
          {[record.platform, record.kernel].filter(Boolean).join(' / ') || '—'}
        </span>
      ),
    },
    {
      title: '可用 / 总内存',
      key: 'memory',
      width: 160,
      align: 'right',
      render: (_: unknown, record) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {record.totalMemory !== undefined
            ? `${formatBytes(record.freeMemory)} / ${formatBytes(record.totalMemory)}`
            : '—'}
        </span>
      ),
    },
    {
      title: '实例 / 运行',
      key: 'instances',
      width: 120,
      align: 'right',
      render: (_: unknown, record) => (
        <span className="tnum">
          {record.instances ?? 0} / {record.running ?? 0}
        </span>
      ),
    },
    {
      title: 'CPU / 内存',
      key: 'usage',
      width: 140,
      align: 'right',
      render: (_: unknown, record) => (
        <span className="tnum">
          {record.cpuUsage !== undefined ? `${(record.cpuUsage * 100).toFixed(1)}%` : '—'} ·{' '}
          {record.memUsage !== undefined ? `${(record.memUsage * 100).toFixed(1)}%` : '—'}
        </span>
      ),
    },
    {
      title: '最后在线',
      dataIndex: 'lastSeenAt',
      width: 170,
      render: (value?: number) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {formatTimestamp(value)}
        </span>
      ),
    },
    {
      title: '',
      key: 'error',
      render: (_: unknown, record) =>
        record.lastError ? <Text type="danger" style={{ fontSize: 12 }}>{record.lastError}</Text> : null,
    },
  ];

  return (
    <>
      <PageHeader
        title="集群"
        description="集群状态、同步区文件、多 Daemon 管理与保险库。部分标签页仅在对应运行模式下可用。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
            刷新
          </Button>
        }
      />

      {errors.length > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="部分数据不可用（与当前运行模式/权限有关）"
          description={errors.join('；')}
        />
      )}

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          defaultActiveKey={backendMode ? 'backend' : 'cluster'}
          items={[
            {
              key: 'cluster',
              label: '集群状态',
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="角色">{cluster?.role ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="监控节点">{cluster?.monitorNodeId ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="自身地址">{cluster?.self?.address ?? '—'}</Descriptions.Item>
                  </Descriptions>
                  <Table<IrixPeer>
                    style={{ marginTop: 16 }}
                    rowKey={(record) => record.id ?? record.address ?? ''}
                    size="small"
                    columns={peerColumns}
                    dataSource={peers.length ? peers : (cluster?.peers ?? [])}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有对等节点" /> }}
                  />
                </div>
              ),
            },
            {
              key: 'files',
              label: `同步区 (${files.length})`,
              children: (
                <div>
                  <Paragraph type="secondary" style={{ fontSize: 12 }}>
                    同步区根目录：<Text code>{filesPath || '/mirrors'}</Text>
                  </Paragraph>
                  <Table<IrixSyncEntry>
                    rowKey={(record) => record.path ?? ''}
                    size="small"
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    dataSource={files}
                    columns={[
                      {
                        title: '路径',
                        dataIndex: 'path',
                        render: (value?: string) => (
                          <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value ?? '—'}</span>
                        ),
                      },
                      {
                        title: '类型',
                        dataIndex: 'type',
                        width: 90,
                        render: (value?: number) => (
                          <Tag variant="outlined" style={{ marginInlineEnd: 0 }}>
                            {value === 0 ? '目录' : '文件'}
                          </Tag>
                        ),
                      },
                      {
                        title: '大小',
                        dataIndex: 'size',
                        width: 110,
                        align: 'right',
                        render: (value?: number) => <span className="tnum">{formatBytes(value)}</span>,
                      },
                    ]}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="同步区为空" />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'backend',
              label: `管理后端 (${daemons.length})`,
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="模式">{backend?.mode ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="版本">{backend?.version ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="主机名">{backend?.host?.hostname ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="系统">
                      {[backend?.host?.os, backend?.host?.arch].filter(Boolean).join(' / ') || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="运行时长">{formatUptime(backend?.host?.uptime)}</Descriptions.Item>
                    <Descriptions.Item label="局域网发现">
                      {backend?.discovery?.enabled ? `开 (${backend.discovery.port})` : '关'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Daemon 总数">{backend?.daemons?.total ?? daemons.length}</Descriptions.Item>
                    <Descriptions.Item label="在线">{backend?.daemons?.online ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="实例总数">{backend?.daemons?.instances ?? 0}</Descriptions.Item>
                  </Descriptions>
                  <Table<IrixBackendDaemon>
                    style={{ marginTop: 16 }}
                    rowKey={(record) => record.id ?? ''}
                    size="small"
                    columns={daemonColumns}
                    dataSource={daemons}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{
                      emptyText: (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description="当前不是 backend 模式，或还没有登记 Daemon"
                        />
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'vault',
              label: '保险库',
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="启用">{vault?.enabled ? '是' : '否'}</Descriptions.Item>
                    <Descriptions.Item label="已初始化">{vault?.initialized ? '是' : '否'}</Descriptions.Item>
                    <Descriptions.Item label="锁定状态">
                      {vault?.locked ? (
                        <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                          已锁定
                        </Tag>
                      ) : (
                        <Tag color="success" style={{ marginInlineEnd: 0 }}>
                          已解锁
                        </Tag>
                      )}
                    </Descriptions.Item>
                  </Descriptions>
                  <Flex gap={8} style={{ marginTop: 12 }} wrap>
                    <Popconfirm
                      title="锁定保险库？"
                      description="会立即清零主密钥并清空全部解锁会话。"
                      okText="锁定"
                      cancelText="取消"
                      onConfirm={async () => {
                        try {
                          await callIrix('/api/vault/lock', { method: 'POST' });
                          message.success('保险库已锁定');
                          router.refresh();
                        } catch (error) {
                          message.error(error instanceof Error ? error.message : String(error));
                        }
                      }}
                    >
                      <Button danger icon={<LockOutlined />}>
                        锁定保险库
                      </Button>
                    </Popconfirm>
                    <Text type="secondary" style={{ fontSize: 12, alignSelf: 'center' }}>
                      初始化 / 解锁 / TOTP 等流程需要 X-Vault-Token 与证书，暂未在此页面开放。
                    </Text>
                  </Flex>
                </div>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
