'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Input,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import { CloudServerOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import StatusTag, { isRunning } from '@/components/StatusTag';
import InstanceActions from '@/components/InstanceActions';
import ConnectionNotice from '@/components/ConnectionNotice';
import CreateInstanceModal from '@/components/CreateInstanceModal';
import { formatBytes } from '@/lib/format';
import type { IrixBackendDaemon, IrixInstanceDetail, IrixInstancePage, IrixMode } from '@/lib/irix/types';

const { Text } = Typography;

type InstancesViewProps = {
  configured: boolean;
  keyword: string;
  data?: IrixInstancePage | null;
  error?: string;
  mode?: IrixMode | null;
  daemons?: IrixBackendDaemon[];
};

export default function InstancesView({
  configured,
  keyword,
  data,
  error,
  mode,
  daemons = [],
}: InstancesViewProps) {
  const router = useRouter();
  const { token } = theme.useToken();
  const [search, setSearch] = useState(keyword);
  const [createOpen, setCreateOpen] = useState(false);
  const backendMode = mode?.mode === 'backend';

  if (!configured) {
    return (
      <>
        <PageHeader title="实例" description="连接 IriX-Node 后管理实例的启停与日志。" />
        <ConnectionNotice configured={false} />
      </>
    );
  }

  const pushQuery = (nextKeyword: string, page?: number) => {
    const params = new URLSearchParams();
    if (nextKeyword.trim()) params.set('keyword', nextKeyword.trim());
    if (page && page > 1) params.set('page', String(page));
    const query = params.toString();
    router.push(`/instances${query ? `?${query}` : ''}`);
  };

  const rows = data?.data ?? [];
  const runningCount = rows.filter((row) => isRunning(row.status)).length;

  const columns: TableProps<IrixInstanceDetail>['columns'] = [
    {
      title: '实例',
      dataIndex: ['config', 'nickname'],
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <Link
            href={`/instances/${record.instanceUuid}${
              record.daemonId ? `?daemonId=${record.daemonId}` : ''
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
      title: 'UUID',
      dataIndex: 'instanceUuid',
      width: 190,
      render: (uuid: string) => (
        <Text
          copyable={{ text: uuid, tooltips: ['复制完整 UUID', '已复制'] }}
          className="tnum"
          style={{ fontSize: 12, whiteSpace: 'nowrap' }}
          title={uuid}
        >
          {uuid.length > 18 ? `${uuid.slice(0, 8)}…${uuid.slice(-4)}` : uuid}
        </Text>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 104,
      render: (status: number) => <StatusTag status={status} />,
    },
    {
      title: '玩家',
      key: 'players',
      width: 96,
      align: 'right',
      render: (_: unknown, record) =>
        typeof record.info?.maxPlayers === 'number' && record.info.maxPlayers > 0 ? (
          <span className="tnum">{`${record.info.currentPlayers ?? 0}/${record.info.maxPlayers}`}</span>
        ) : (
          <span style={{ color: token.colorTextTertiary }}>—</span>
        ),
    },
    {
      title: '目录占用',
      dataIndex: 'space',
      width: 110,
      align: 'right',
      render: (space?: number) => <span className="tnum">{formatBytes(space)}</span>,
    },
    {
      title: '操作',
      key: 'actions',
      width: 90,
      align: 'right',
      render: (_: unknown, record) => (
        <InstanceActions
          uuid={record.instanceUuid}
          daemonId={record.daemonId}
          started={isRunning(record.status)}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="实例"
        description={
          backendMode
            ? '实例来自管理后端聚合的各节点；创建、启停、命令、文件与日志均经后端代理到对应 Daemon。'
            : '实例启停、命令下发与日志查看，全部经 BFF 转发到 IriX-Node。'
        }
        extra={
          <Space size={8} wrap>
            <Tag style={{ marginInlineEnd: 0 }}>本页 {rows.length} 个</Tag>
            <Tag color="success" style={{ marginInlineEnd: 0 }}>
              运行中 {runningCount}
            </Tag>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              创建实例
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      {error && (
        <Alert
          type="error"
          showIcon
          message="实例列表获取失败"
          description={error}
          style={{ marginBottom: 16 }}
        />
      )}

      <Card styles={{ body: { padding: 16 } }} style={{ marginBottom: 16 }}>
        <Flex justify="space-between" gap={12} wrap>
          <Input.Search
            allowClear
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onSearch={(value) => pushQuery(value, 1)}
            enterButton={
              <Button type="primary" icon={<SearchOutlined />}>
                搜索
              </Button>
            }
            placeholder="按实例昵称过滤"
            style={{ width: 320 }}
          />
          <Text type="secondary" style={{ fontSize: 12, alignSelf: 'center' }}>
            <CloudServerOutlined /> {data?.total ?? 0} 个实例 · 每页 {data?.pageSize ?? 20} 条
          </Text>
        </Flex>
      </Card>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<IrixInstanceDetail>
          rowKey="instanceUuid"
          size="middle"
          columns={columns}
          dataSource={rows}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={keyword ? `没有匹配「${keyword}」的实例` : '还没有实例，去 IriX-Node 创建一个'}
              />
            ),
          }}
          pagination={
            data && data.total > data.pageSize
              ? {
                  current: data.page,
                  pageSize: data.pageSize,
                  total: data.total,
                  size: 'small',
                  showSizeChanger: false,
                  showTotal: (total) => `共 ${total} 个`,
                  onChange: (page) => pushQuery(keyword, page),
                }
              : false
          }
        />
      </Card>

      <CreateInstanceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        backendMode={backendMode}
        daemons={daemons}
        onCreated={(uuid, daemonId) => {
          setCreateOpen(false);
          router.push(`/instances/${uuid}${daemonId ? `?daemonId=${encodeURIComponent(daemonId)}` : ''}`);
          router.refresh();
        }}
      />
    </>
  );
}
