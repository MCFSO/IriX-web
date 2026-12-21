'use client';

import { Empty, Table, Tag, Typography, theme } from 'antd';
import type { TableProps } from 'antd';
import { formatBytes } from '@/lib/format';
import type { IrixPluginItem } from '@/lib/irix/types';

const { Text } = Typography;

type Props = {
  items: IrixPluginItem[];
  error?: string;
};

export default function InstancePluginsTab({ items, error }: Props) {
  const { token } = theme.useToken();

  const columns: TableProps<IrixPluginItem>['columns'] = [
    {
      title: '插件',
      dataIndex: 'name',
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <div style={{ fontWeight: 550 }}>{record.name || record.fileName || '未命名'}</div>
          <div style={{ fontSize: 12, color: token.colorTextTertiary }}>
            {record.description || record.fileName || '—'}
          </div>
        </div>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 110,
      render: (type?: string) => (
        <Tag variant="outlined" style={{ marginInlineEnd: 0 }}>
          {type || '—'}
        </Tag>
      ),
    },
    {
      title: '版本',
      dataIndex: 'version',
      width: 110,
      render: (version?: string) => <span className="tnum">{version || '—'}</span>,
    },
    {
      title: '大小',
      dataIndex: 'size',
      width: 100,
      align: 'right',
      render: (size?: number) => <span className="tnum">{formatBytes(size)}</span>,
    },
    {
      title: '路径',
      dataIndex: 'path',
      render: (path?: string) => (
        <Text style={{ fontFamily: 'monospace', fontSize: 12 }} ellipsis={{ tooltip: path }}>
          {path || '—'}
        </Text>
      ),
    },
  ];

  if (error) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={error} style={{ padding: 24 }} />;
  }

  return (
    <Table<IrixPluginItem>
      rowKey={(record) => record.path ?? record.fileName ?? ''}
      size="small"
      columns={columns}
      dataSource={items}
      pagination={false}
      scroll={{ x: 'max-content' }}
      locale={{
        emptyText: (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有检测到插件 / Mod 元数据" />
        ),
      }}
    />
  );
}
