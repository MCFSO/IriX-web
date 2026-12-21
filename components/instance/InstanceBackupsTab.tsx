'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  App,
  Button,
  Empty,
  Flex,
  Modal,
  Popconfirm,
  Progress,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import { CloudDownloadOutlined, HistoryOutlined, ReloadOutlined } from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp } from '@/lib/format';
import type { IrixBackupItem, IrixJobProgress, IrixTicket } from '@/lib/irix/types';

const { Text } = Typography;

type Props = {
  uuid: string;
  daemonId?: string;
  items: IrixBackupItem[];
  error?: string;
};

type JobState = {
  open: boolean;
  title: string;
  status?: string;
  percent?: number;
  message?: string;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function InstanceBackupsTab({ uuid, daemonId, items, error }: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [busy, setBusy] = useState<string | null>(null);
  const [job, setJob] = useState<JobState>({ open: false, title: '' });
  const [ticket, setTicket] = useState<{ open: boolean; value?: IrixTicket; path?: string }>({
    open: false,
  });

  const pollJob = async (jobId: string, title: string) => {
    setJob({ open: true, title, status: 'pending', percent: 0 });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        const progress = await callIrix<IrixJobProgress>('/api/instance/snapshot-progress', {
          query: { jobId },
        });
        setJob({
          open: true,
          title,
          status: progress?.status,
          percent: Math.round((progress?.percent ?? 0) * 100),
          message: progress?.message ?? progress?.archivePath,
        });
        if (progress?.status === 'done' || progress?.status === 'failed') {
          if (progress.status === 'done') {
            message.success(`${title}完成`);
            router.refresh();
          } else {
            message.error(progress?.message ?? `${title}失败`);
          }
          return;
        }
      } catch (err) {
        setJob((prev) => ({ ...prev, status: 'polling-failed', message: String(err) }));
        return;
      }
      await sleep(1200);
    }
    setJob((prev) => ({ ...prev, status: 'timeout', message: '轮询超时，请稍后刷新确认' }));
  };

  const createSnapshot = async () => {
    setBusy('snapshot');
    try {
      const result = await callIrix<{ jobId?: string }>('/api/instance/snapshot', {
        method: 'POST',
        body: { uuid, daemonId },
      });
      if (result?.jobId) await pollJob(result.jobId, '创建快照');
      else message.success('快照任务已提交');
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const restore = async (record: IrixBackupItem) => {
    if (!record.path) return;
    setBusy(`restore:${record.path}`);
    try {
      const result = await callIrix<{ jobId?: string }>('/api/instance/restore', {
        method: 'POST',
        body: { uuid, archivePath: record.path, daemonId },
      });
      if (result?.jobId) await pollJob(result.jobId, '恢复快照');
      else message.success('恢复任务已提交');
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const requestDownload = async (record: IrixBackupItem) => {
    if (!record.path) return;
    try {
      const value = await callIrix<IrixTicket>('/api/instance/backups/download', {
        method: 'POST',
        query: { uuid, daemonId },
        body: { path: record.path, uuid },
      });
      setTicket({ open: true, value, path: record.path });
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    }
  };

  const columns: TableProps<IrixBackupItem>['columns'] = [
    {
      title: '备份文件',
      dataIndex: 'fileName',
      render: (value: string) => <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value}</span>,
    },
    {
      title: '大小',
      dataIndex: 'size',
      width: 110,
      align: 'right',
      render: (size?: number) => <span className="tnum">{formatBytes(size)}</span>,
    },
    {
      title: '时间',
      dataIndex: 'mtime',
      width: 170,
      render: (mtime?: number | string) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {formatTimestamp(mtime)}
        </span>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 170,
      align: 'right',
      render: (_: unknown, record) => (
        <Space size={4}>
          <Popconfirm
            title="恢复这个快照？"
            description="恢复后实例保持停止状态。"
            okText="恢复"
            cancelText="取消"
            onConfirm={() => void restore(record)}
          >
            <Button size="small" loading={busy === `restore:${record.path}`} icon={<HistoryOutlined />}>
              恢复
            </Button>
          </Popconfirm>
          <Button
            size="small"
            icon={<CloudDownloadOutlined />}
            aria-label="下载票据"
            onClick={() => void requestDownload(record)}
          />
          <Popconfirm
            title="删除这个备份？"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={async () => {
              try {
                await callIrix('/api/instance/backups', {
                  method: 'DELETE',
                  query: { uuid, daemonId },
                  body: { paths: [record.path] },
                });
                message.success('已删除');
                router.refresh();
              } catch (err) {
                message.error(err instanceof Error ? err.message : String(err));
              }
            }}
          >
            <Button size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 12 }}>
        <span style={{ fontSize: 12, color: token.colorTextTertiary }}>
          共 {items.length} 个备份，按时间新 → 旧
        </span>
        <Space size={8}>
          <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
            刷新
          </Button>
          <Button type="primary" loading={busy === 'snapshot'} onClick={() => void createSnapshot()}>
            创建快照
          </Button>
        </Space>
      </Flex>

      {error && <Text type="danger">{error}</Text>}

      <Table<IrixBackupItem>
        rowKey={(record) => record.path ?? record.fileName ?? ''}
        size="small"
        columns={columns}
        dataSource={items}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有备份，点右上角创建快照" /> }}
      />

      <Modal
        title={job.title || '任务进度'}
        open={job.open}
        onCancel={() => setJob({ open: false, title: '' })}
        footer={<Button onClick={() => setJob({ open: false, title: '' })}>关闭</Button>}
        destroyOnHidden
      >
        <Progress
          percent={job.percent ?? 0}
          status={job.status === 'failed' ? 'exception' : job.status === 'done' ? 'success' : 'active'}
        />
        <div style={{ marginTop: 8 }}>
          <Tag color={job.status === 'failed' ? 'error' : job.status === 'done' ? 'success' : 'processing'}>
            {job.status ?? 'pending'}
          </Tag>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {job.message ?? '处理中…'}
          </Text>
        </div>
      </Modal>

      <Modal
        title="备份下载票据"
        open={ticket.open}
        onCancel={() => setTicket({ open: false })}
        footer={<Button onClick={() => setTicket({ open: false })}>关闭</Button>}
        destroyOnHidden
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <div>
            文件：<Text code>{ticket.path}</Text>
          </div>
          <div>
            票据密码：<Text copyable code>{ticket.value?.password ?? '—'}</Text>
          </div>
          <div>
            直连地址：<Text copyable code>{ticket.value?.addr ?? '—'}</Text>
          </div>
        </Space>
      </Modal>
    </div>
  );
}
