'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, Col, Descriptions, Empty, Flex, Row, Space, Table, Tag, theme } from 'antd';
import type { TableProps } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import Sparkline from '@/components/Sparkline';
import { formatBytes, formatTimestamp, formatUptime } from '@/lib/format';
import type { IrixInstanceStats, IrixMetricSample } from '@/lib/irix/types';

type Props = {
  uuid: string;
  stats?: IrixInstanceStats | null;
  samples?: IrixMetricSample[];
  error?: string;
};

function bps(value?: number): string {
  if (value === undefined || value === null) return '—';
  return `${formatBytes(value)}/s`;
}

export default function InstanceMetricsTab({ uuid, stats, samples = [], error }: Props) {
  const router = useRouter();
  const { token } = theme.useToken();

  const cpuSamples = samples.map((item) => item.cpu ?? 0);
  const memSamples = samples.map((item) => item.memoryMb ?? 0);

  const columns: TableProps<IrixMetricSample>['columns'] = [
    {
      title: '时间',
      dataIndex: 'time',
      width: 150,
      render: (time?: number) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {time ? formatTimestamp(time) : '—'}
        </span>
      ),
    },
    {
      title: 'CPU',
      dataIndex: 'cpu',
      width: 90,
      align: 'right',
      render: (value?: number) => <span className="tnum">{value?.toFixed(1) ?? '—'}%</span>,
    },
    {
      title: '内存',
      dataIndex: 'memoryMb',
      width: 100,
      align: 'right',
      render: (value?: number) => <span className="tnum">{value ? `${value} MB` : '—'}</span>,
    },
    {
      title: '下载',
      dataIndex: 'downloadBps',
      width: 120,
      align: 'right',
      render: (value?: number) => <span className="tnum">{bps(value)}</span>,
    },
    {
      title: '上传',
      dataIndex: 'uploadBps',
      width: 120,
      align: 'right',
      render: (value?: number) => <span className="tnum">{bps(value)}</span>,
    },
  ];

  return (
    <div>
      <Flex justify="space-between" align="center" style={{ marginBottom: 12 }} wrap gap={8}>
        <span style={{ fontSize: 12, color: token.colorTextTertiary }}>
          实例 {uuid} · 采样环形保留最近 60 条
        </span>
        <Button size="small" icon={<ReloadOutlined />} onClick={() => router.refresh()}>
          刷新
        </Button>
      </Flex>

      {error && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={error} style={{ padding: 24 }} />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <Card size="small" title="当前状态">
            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="CPU">
                {stats?.cpuPercent !== undefined ? `${stats.cpuPercent.toFixed(1)}%` : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="内存">
                {stats?.memoryMb !== undefined ? `${stats.memoryMb} MB` : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="下载">{bps(stats?.networkDownloadBps)}</Descriptions.Item>
              <Descriptions.Item label="上传">{bps(stats?.networkUploadBps)}</Descriptions.Item>
              <Descriptions.Item label="运行时长">{formatUptime(stats?.uptimeSec)}</Descriptions.Item>
              <Descriptions.Item label="PID">{stats?.pid ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="玩家">
                {typeof stats?.maxPlayers === 'number' && stats.maxPlayers > 0 ? (
                  <Tag style={{ marginInlineEnd: 0 }}>
                    {stats.players ?? 0} / {stats.maxPlayers}
                  </Tag>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="TPS">{stats?.tps ?? '—'}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>

        <Col xs={24} md={12}>
          <Card size="small" title="CPU / 内存走势" style={{ height: '100%' }}>
            {cpuSamples.length > 1 ? (
              <Space direction="vertical" size={14} style={{ display: 'flex' }}>
                <div>
                  <div style={{ fontSize: 12, color: token.colorTextSecondary, marginBottom: 4 }}>
                    CPU %
                  </div>
                  <Sparkline data={cpuSamples} height={64} color="#4f46e5" />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: token.colorTextSecondary, marginBottom: 4 }}>
                    内存 MB
                  </div>
                  <Sparkline data={memSamples} height={64} color="#06b6d4" />
                </div>
              </Space>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无采样数据" />
            )}
          </Card>
        </Col>

        <Col span={24}>
          <Card size="small" title="采样明细" styles={{ body: { padding: 0 } }}>
            <Table<IrixMetricSample>
              rowKey={(record) => String(record.time)}
              size="small"
              columns={columns}
              dataSource={[...samples].reverse().slice(0, 20)}
              pagination={false}
              scroll={{ x: 'max-content' }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无采样" /> }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}
