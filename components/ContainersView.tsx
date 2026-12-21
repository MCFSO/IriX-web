'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Dropdown,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import {
  CloudDownloadOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
} from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import JsonBlock from '@/components/JsonBlock';
import LogPanel from '@/components/LogPanel';
import FileUploadButton from '@/components/FileUploadButton';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp } from '@/lib/format';
import type {
  IrixContainer,
  IrixContainerInfo,
  IrixContainerStats,
  IrixImage,
  IrixJobProgress,
  IrixNetwork,
  IrixTicket,
  IrixVolume,
} from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type Props = {
  info?: IrixContainerInfo | null;
  infoError?: string;
  containers: IrixContainer[];
  containersError?: string;
  images: IrixImage[];
  volumes: IrixVolume[];
  networks: IrixNetwork[];
};

type CreateValues = {
  name?: string;
  image: string;
  command?: string;
  workdir?: string;
  ports?: string;
  volumes?: string;
  env?: string;
  restartPolicy?: string;
  memoryMb?: number;
  cpus?: number;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function toList(value?: string): string[] {
  return (value ?? '')
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toEnv(value?: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of (value ?? '').split('\n')) {
    const index = line.indexOf('=');
    if (index <= 0) continue;
    env[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return env;
}

export default function ContainersView({
  info,
  infoError,
  containers,
  containersError,
  images,
  volumes,
  networks,
}: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<CreateValues>();

  const [logs, setLogs] = useState<{ open: boolean; id: string; name: string }>({
    open: false,
    id: '',
    name: '',
  });
  const [exec, setExec] = useState<{ open: boolean; id: string; command: string; output: string; running: boolean }>(
    { open: false, id: '', command: '', output: '', running: false },
  );
  const [stats, setStats] = useState<{ open: boolean; id: string; value?: IrixContainerStats }>({
    open: false,
    id: '',
  });
  const [limits, setLimits] = useState<{ open: boolean; id: string; memoryMb?: number; cpus?: number }>({
    open: false,
    id: '',
  });
  const [ticket, setTicket] = useState<{ open: boolean; title: string; value?: IrixTicket }>({
    open: false,
    title: '',
  });

  // 镜像相关
  const [pullOpen, setPullOpen] = useState(false);
  const [pullName, setPullName] = useState('');
  const [buildOpen, setBuildOpen] = useState(false);
  const [buildForm] = Form.useForm<{ name: string; tag: string; dockerfile?: string }>();
  const [buildJob, setBuildJob] = useState<{ open: boolean; percent: number; status?: string; log?: string[] }>(
    { open: false, percent: 0 },
  );
  const [importOpen, setImportOpen] = useState(false);
  const [importForm] = Form.useForm<{ fileName: string; name: string }>();

  // 归档
  const [archiveForm] = Form.useForm<{ path: string; archive?: string }>();
  const [restoreForm] = Form.useForm<{ file: string; destPath: string }>();

  const available = info?.available !== false;

  const run = async (
    key: string,
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      query?: Record<string, string | number | undefined>;
      body?: unknown;
      success: string;
    },
  ) => {
    setBusy(key);
    try {
      await callIrix(path, { method: options.method, query: options.query, body: options.body });
      message.success(options.success);
      router.refresh();
      return true;
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const pollBuild = async (jobId: string) => {
    setBuildJob({ open: true, percent: 0, status: 'building' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        const progress = await callIrix<IrixJobProgress>('/api/image/build-progress', {
          query: { jobId },
        });
        setBuildJob({
          open: true,
          percent: progress?.status === 'done' ? 100 : Math.min(95, (attempt + 1) * 3),
          status: progress?.status,
          log: progress?.log,
        });
        if (progress?.status === 'done' || progress?.status === 'failed') {
          if (progress.status === 'done') message.success('镜像构建完成');
          else message.error('镜像构建失败');
          router.refresh();
          return;
        }
      } catch (error) {
        message.error(error instanceof Error ? error.message : String(error));
        return;
      }
      await sleep(1500);
    }
  };

  const containerColumns: TableProps<IrixContainer>['columns'] = [
    {
      title: '容器',
      dataIndex: 'name',
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <div style={{ fontWeight: 550 }}>{record.name || record.id?.slice(0, 12)}</div>
          <div style={{ fontSize: 12, color: token.colorTextTertiary }}>{record.image}</div>
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'state',
      width: 110,
      render: (state?: string, record?) => {
        const runningState = (state ?? '').toLowerCase() === 'running';
        return (
          <Tag color={runningState ? 'success' : 'default'} style={{ marginInlineEnd: 0 }}>
            {state || record?.status || '—'}
          </Tag>
        );
      },
    },
    {
      title: '端口',
      dataIndex: 'ports',
      width: 160,
      render: (ports?: string[]) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {(ports ?? []).join(', ') || '—'}
        </span>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 160,
      render: (value?: string) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {value ? formatTimestamp(value) : '—'}
        </span>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 92,
      align: 'right',
      render: (_: unknown, record) => {
        const id = record.id ?? record.name ?? '';
        const running = (record.state ?? '').toLowerCase() === 'running';
        return (
          <Space size={2}>
            <Button
              type="text"
              size="small"
              aria-label={running ? '停止' : '启动'}
              icon={running ? <StopOutlined /> : <PlayCircleOutlined />}
              loading={busy === `toggle:${id}`}
              onClick={() =>
                void run(`toggle:${id}`, `/api/container/${encodeURIComponent(id)}/${running ? 'stop' : 'start'}`, {
                  method: 'POST',
                  success: running ? '已停止' : '已启动',
                })
              }
            />
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'restart', label: '重启' },
                  { key: 'logs', label: '查看日志' },
                  { key: 'exec', label: '执行命令' },
                  { key: 'stats', label: '资源统计' },
                  { key: 'limits', label: '修改资源限制' },
                  { key: 'clone', label: '克隆容器' },
                  { key: 'export', label: '导出为归档' },
                  { type: 'divider' as const },
                  { key: 'kill', label: '强制终止', danger: true },
                  { key: 'delete', label: '删除容器', danger: true },
                ],
                onClick: async ({ key }) => {
                  if (key === 'logs') setLogs({ open: true, id, name: record.name ?? id });
                  else if (key === 'exec') setExec({ open: true, id, command: '', output: '', running: false });
                  else if (key === 'stats') {
                    setStats({ open: true, id });
                    try {
                      const value = await callIrix<IrixContainerStats>(
                        `/api/container/${encodeURIComponent(id)}/stats`,
                      );
                      setStats({ open: true, id, value });
                    } catch (error) {
                      message.error(error instanceof Error ? error.message : String(error));
                    }
                  } else if (key === 'limits') {
                    setLimits({ open: true, id, memoryMb: undefined, cpus: undefined });
                  } else if (key === 'restart') {
                    void run(`restart:${id}`, `/api/container/${encodeURIComponent(id)}/restart`, {
                      method: 'POST',
                      success: '已重启',
                    });
                  } else if (key === 'clone') {
                    void run(`clone:${id}`, `/api/container/${encodeURIComponent(id)}/clone`, {
                      method: 'POST',
                      body: {},
                      success: '已克隆',
                    });
                  } else if (key === 'export') {
                    try {
                      const value = await callIrix<IrixTicket>(
                        `/api/container/${encodeURIComponent(id)}/export`,
                        { method: 'POST' },
                      );
                      setTicket({ open: true, title: `导出容器 ${record.name ?? id}`, value });
                    } catch (error) {
                      message.error(error instanceof Error ? error.message : String(error));
                    }
                  } else if (key === 'kill') {
                    void run(`kill:${id}`, `/api/container/${encodeURIComponent(id)}/kill`, {
                      method: 'POST',
                      success: '已强制终止',
                    });
                  } else if (key === 'delete') {
                    Modal.confirm({
                      title: '删除容器？',
                      content: '运行中的容器会被强制删除。',
                      okText: '删除',
                      okButtonProps: { danger: true },
                      cancelText: '取消',
                      onOk: () =>
                        run(`delete:${id}`, `/api/container/${encodeURIComponent(id)}`, {
                          method: 'DELETE',
                          query: { force: '1' },
                          success: '已删除',
                        }),
                    });
                  }
                },
              }}
            >
              <Button type="text" size="small" aria-label="更多操作" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        );
      },
    },
  ];

  const imageColumns: TableProps<IrixImage>['columns'] = [
    {
      title: '镜像',
      dataIndex: 'tags',
      render: (tags?: string[], record?) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>
          {(tags ?? []).join(', ') || record?.id?.slice(0, 16) || '—'}
        </span>
      ),
    },
    {
      title: '大小',
      dataIndex: 'sizeBytes',
      width: 110,
      align: 'right',
      render: (size?: number) => <span className="tnum">{formatBytes(size)}</span>,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (value?: string) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {value ? formatTimestamp(value) : '—'}
        </span>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 80,
      align: 'right',
      render: (_: unknown, record) => {
        const name = record.tags?.[0] ?? record.id ?? '';
        return (
          <Popconfirm
            title="删除这个镜像？"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              void run(`rmi:${name}`, `/api/image/${encodeURIComponent(name)}`, {
                method: 'DELETE',
                success: '镜像已删除',
              })
            }
          >
            <Button size="small" danger loading={busy === `rmi:${name}`}>
              删除
            </Button>
          </Popconfirm>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="容器"
        description="通过容器运行时管理容器、镜像、数据卷与节点归档。"
        extra={
          <Space>
            {info?.runtime && (
              <Tag color={available ? 'processing' : 'error'} style={{ marginInlineEnd: 0 }}>
                {info.runtime} {info.version ? `v${info.version}` : ''}
              </Tag>
            )}
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      {(!available || infoError) && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="容器运行时不可用"
          description={
            infoError ??
            info?.error ??
            '当前节点没有可用的容器运行时（Docker/Podman），容器相关操作会被后端拒绝。'
          }
        />
      )}
      {containersError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
          message="容器列表获取失败"
          description={containersError}
        />
      )}

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          defaultActiveKey="containers"
          items={[
            {
              key: 'containers',
              label: `容器 (${containers.length})`,
              children: (
                <div>
                  <Flex justify="space-between" style={{ marginBottom: 12 }} wrap gap={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {info?.platform ? `平台 ${info.platform} · ` : ''}
                      共 {containers.length} 个容器
                    </Text>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
                      创建容器
                    </Button>
                  </Flex>

                  <Table<IrixContainer>
                    rowKey={(record) => record.id ?? record.name ?? ''}
                    size="middle"
                    columns={containerColumns}
                    dataSource={containers}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{
                      emptyText: (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有容器" />
                      ),
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'images',
              label: `镜像 (${images.length})`,
              children: (
                <div>
                  <Flex justify="space-between" style={{ marginBottom: 12 }} wrap gap={8}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      共 {images.length} 个镜像
                    </Text>
                    <Space size={8} wrap>
                      <Button icon={<CloudDownloadOutlined />} onClick={() => setPullOpen(true)}>
                        拉取镜像
                      </Button>
                      <Button onClick={() => setBuildOpen(true)}>构建镜像</Button>
                      <Button onClick={() => setImportOpen(true)}>导入镜像</Button>
                    </Space>
                  </Flex>
                  <Table<IrixImage>
                    rowKey={(record) => record.id ?? ''}
                    size="middle"
                    columns={imageColumns}
                    dataSource={images}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有镜像" />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'volumes',
              label: `数据卷 (${volumes.length})`,
              children: (
                <Table<IrixVolume>
                  rowKey={(record) => record.name ?? ''}
                  size="middle"
                  pagination={false}
                  dataSource={volumes}
                  scroll={{ x: 'max-content' }}
                  columns={[
                    { title: '名称', dataIndex: 'name' },
                    { title: '驱动', dataIndex: 'driver', width: 120 },
                    {
                      title: '挂载点',
                      dataIndex: 'mountpoint',
                      render: (value?: string) => (
                        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value ?? '—'}</span>
                      ),
                    },
                    {
                      title: '',
                      key: 'ops',
                      width: 80,
                      align: 'right',
                      render: (_: unknown, record) => (
                        <Popconfirm
                          title="删除数据卷？"
                          okText="删除"
                          cancelText="取消"
                          okButtonProps={{ danger: true }}
                          onConfirm={() =>
                            void run(`rmv:${record.name}`, `/api/volume/${encodeURIComponent(record.name ?? '')}`, {
                              method: 'DELETE',
                              success: '数据卷已删除',
                            })
                          }
                        >
                          <Button size="small" danger>
                            删除
                          </Button>
                        </Popconfirm>
                      ),
                    },
                  ]}
                  locale={{
                    emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有数据卷" />,
                  }}
                />
              ),
            },
            {
              key: 'networks',
              label: `网络 (${networks.length})`,
              children: (
                <Table<IrixNetwork>
                  rowKey={(record) => record.name ?? ''}
                  size="middle"
                  pagination={false}
                  dataSource={networks}
                  columns={[
                    { title: '名称', dataIndex: 'name' },
                    { title: '驱动', dataIndex: 'driver', width: 140 },
                    {
                      title: '子网',
                      dataIndex: 'subnet',
                      width: 200,
                      render: (value?: string) => <span className="tnum">{value ?? '—'}</span>,
                    },
                  ]}
                  locale={{
                    emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有自定义网络" />,
                  }}
                />
              ),
            },
            {
              key: 'archive',
              label: '节点归档',
              children: (
                <Row gutter={[16, 16]}>
                  <Col xs={24} md={12}>
                    <Card size="small" title="创建归档">
                      <Form form={archiveForm} layout="vertical" onFinish={(values) => void runArchiveCreate(values)}>
                        <Form.Item
                          name="path"
                          label="要压缩的节点路径"
                          rules={[{ required: true, message: '请输入绝对路径' }]}
                        >
                          <Input placeholder="/srv/irix/survival" />
                        </Form.Item>
                        <Form.Item name="archive" label="归档文件名（可选）">
                          <Input placeholder="留空则由后端生成" />
                        </Form.Item>
                        <Button type="primary" htmlType="submit" loading={busy === 'archive:create'}>
                          创建归档
                        </Button>
                      </Form>
                    </Card>
                  </Col>
                  <Col xs={24} md={12}>
                    <Card size="small" title="上传 / 恢复归档">
                      <Space direction="vertical" size={12} style={{ width: '100%' }}>
                        <FileUploadButton
                          endpoint="/api/container/archive/upload"
                          label="上传归档文件"
                          onDone={(result) => {
                            const path = (result as { path?: string })?.path;
                            if (path) void restoreForm.setFieldsValue({ file: path });
                            router.refresh();
                          }}
                        />
                        <Form
                          form={restoreForm}
                          layout="vertical"
                          onFinish={(values) => void runRestoreArchive(values)}
                        >
                          <Form.Item
                            name="file"
                            label="归档文件名"
                            rules={[{ required: true, message: '请输入归档文件名' }]}
                          >
                            <Input placeholder="backup-2026.zip" />
                          </Form.Item>
                          <Form.Item
                            name="destPath"
                            label="恢复到（绝对路径）"
                            rules={[{ required: true, message: '请输入目标绝对路径' }]}
                          >
                            <Input placeholder="/srv/irix/restore" />
                          </Form.Item>
                          <Button htmlType="submit" loading={busy === 'archive:restore'}>
                            恢复归档
                          </Button>
                        </Form>
                        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                          下载归档请用后端直连地址：
                          <Text code>/api/container/archive?file=文件名</Text>
                        </Paragraph>
                      </Space>
                    </Card>
                  </Col>
                </Row>
              ),
            },
          ]}
        />
      </Card>

      {/* 创建容器 */}
      <Modal
        title="创建容器"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        okText="创建"
        cancelText="取消"
        width={640}
        confirmLoading={busy === 'container:create'}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => void createContainer(values)}
          initialValues={{ restartPolicy: 'unless-stopped' }}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="name" label="容器名">
                <Input placeholder="irix-mc" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="image" label="镜像" rules={[{ required: true, message: '请输入镜像名' }]}>
                <Input placeholder="itzg/minecraft-server:latest" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="command" label="启动命令">
            <Input placeholder="可选，例如 java -jar server.jar" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="ports" label="端口映射（逗号分隔）">
                <Input placeholder="25565:25565" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="volumes" label="挂载（逗号分隔）">
                <Input placeholder="/srv/mc:/data" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="env" label="环境变量（每行 KEY=VALUE）">
            <Input.TextArea rows={3} placeholder={'EULA=TRUE\nMEMORY=4G'} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="restartPolicy" label="重启策略">
                <Select
                  options={[
                    { value: 'no', label: 'no' },
                    { value: 'unless-stopped', label: 'unless-stopped' },
                    { value: 'always', label: 'always' },
                    { value: 'on-failure', label: 'on-failure' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="memoryMb" label="内存上限 (MB)">
                <InputNumber min={0} style={{ width: '100%' }} placeholder="4096" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="cpus" label="CPU 核数">
                <InputNumber min={0} step={0.5} style={{ width: '100%' }} placeholder="2" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      {/* 容器日志 */}
      <Modal
        title={`容器日志 · ${logs.name}`}
        open={logs.open}
        onCancel={() => setLogs({ open: false, id: '', name: '' })}
        width={820}
        footer={<Button onClick={() => setLogs({ open: false, id: '', name: '' })}>关闭</Button>}
        destroyOnHidden
      >
        {logs.open && (
          <LogPanel
            endpoint={`/api/container/${encodeURIComponent(logs.id)}/logs`}
            query={{ tail: 200 }}
            height={420}
            autoMs={0}
            hint="默认取最后 200 行"
          />
        )}
      </Modal>

      {/* exec */}
      <Modal
        title="容器内执行命令"
        open={exec.open}
        onCancel={() => setExec({ open: false, id: '', command: '', output: '', running: false })}
        onOk={() => void runExec()}
        okText="执行"
        cancelText="关闭"
        confirmLoading={exec.running}
        width={720}
        destroyOnHidden
      >
        <Input.TextArea
          rows={2}
          value={exec.command}
          onChange={(event) => setExec((prev) => ({ ...prev, command: event.target.value }))}
          placeholder="例如 ls -al /data（经 sh -c 包装）"
        />
        {exec.output && (
          <pre
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 10,
              maxHeight: 320,
              overflow: 'auto',
              background: '#0b0b0f',
              color: '#d7d7e0',
              fontSize: 12,
            }}
          >
            {exec.output}
          </pre>
        )}
      </Modal>

      {/* stats */}
      <Modal
        title="容器资源统计"
        open={stats.open}
        onCancel={() => setStats({ open: false, id: '' })}
        footer={<Button onClick={() => setStats({ open: false, id: '' })}>关闭</Button>}
        destroyOnHidden
      >
        <Descriptions column={1} size="small" colon={false}>
          <Descriptions.Item label="CPU">
            {stats.value?.cpuPercent !== undefined ? `${stats.value.cpuPercent.toFixed(1)}%` : '—'}
          </Descriptions.Item>
          <Descriptions.Item label="内存">
            {formatBytes(stats.value?.memoryBytes)} / {formatBytes(stats.value?.memoryLimitBytes)}
          </Descriptions.Item>
          <Descriptions.Item label="网络接收">{formatBytes(stats.value?.netRxBytes)}</Descriptions.Item>
          <Descriptions.Item label="网络发送">{formatBytes(stats.value?.netTxBytes)}</Descriptions.Item>
        </Descriptions>
        <JsonBlock value={stats.value} maxHeight={200} />
      </Modal>

      {/* limits */}
      <Modal
        title="修改资源限制"
        open={limits.open}
        onCancel={() => setLimits({ open: false, id: '' })}
        onOk={async () => {
          const ok = await run('limits', `/api/container/${encodeURIComponent(limits.id)}/limits`, {
            method: 'POST',
            body: { memoryMb: limits.memoryMb, cpus: limits.cpus },
            success: '资源限制已更新',
          });
          if (ok) setLimits({ open: false, id: '' });
        }}
        okText="保存"
        cancelText="取消"
        confirmLoading={busy === 'limits'}
        destroyOnHidden
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div>
            <div style={{ fontSize: 12, marginBottom: 4 }}>内存上限 (MB)</div>
            <InputNumber
              min={0}
              value={limits.memoryMb}
              onChange={(value) => setLimits((prev) => ({ ...prev, memoryMb: Number(value ?? 0) }))}
              style={{ width: '100%' }}
            />
          </div>
          <div>
            <div style={{ fontSize: 12, marginBottom: 4 }}>CPU 核数</div>
            <InputNumber
              min={0}
              step={0.5}
              value={limits.cpus}
              onChange={(value) => setLimits((prev) => ({ ...prev, cpus: Number(value ?? 0) }))}
              style={{ width: '100%' }}
            />
          </div>
        </Space>
      </Modal>

      {/* 票据 */}
      <Modal
        title={ticket.title}
        open={ticket.open}
        onCancel={() => setTicket({ open: false, title: '' })}
        footer={<Button onClick={() => setTicket({ open: false, title: '' })}>关闭</Button>}
        destroyOnHidden
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <div>
            票据密码：<Text copyable code>{ticket.value?.password ?? '—'}</Text>
          </div>
          <div>
            直连地址：<Text copyable code>{ticket.value?.addr ?? '—'}</Text>
          </div>
          {ticket.value?.fileName && (
            <div>
              归档路径：<Text code>{ticket.value.fileName}</Text>
            </div>
          )}
        </Space>
      </Modal>

      {/* 拉取镜像 */}
      <Modal
        title="拉取镜像"
        open={pullOpen}
        onCancel={() => setPullOpen(false)}
        onOk={async () => {
          if (!pullName.trim()) {
            message.warning('请输入镜像名');
            return;
          }
          const ok = await run('pull', '/api/image/pull', {
            method: 'POST',
            body: { name: pullName.trim() },
            success: '镜像拉取完成',
          });
          if (ok) {
            setPullOpen(false);
            setPullName('');
          }
        }}
        okText="拉取"
        cancelText="取消"
        confirmLoading={busy === 'pull'}
        destroyOnHidden
      >
        <Input
          value={pullName}
          onChange={(event) => setPullName(event.target.value)}
          placeholder="nginx:latest"
          autoFocus
        />
        <Text type="secondary" style={{ fontSize: 12 }}>
          拉取可能耗时较久，后端最长等待 10 分钟。
        </Text>
      </Modal>

      {/* 构建镜像 */}
      <Modal
        title="构建镜像"
        open={buildOpen}
        onCancel={() => setBuildOpen(false)}
        onOk={() => buildForm.submit()}
        okText="开始构建"
        cancelText="取消"
        confirmLoading={busy === 'build'}
        destroyOnHidden
      >
        <Form
          form={buildForm}
          layout="vertical"
          onFinish={async (values) => {
            setBusy('build');
            try {
              const result = await callIrix<{ jobId?: string }>('/api/image/build', {
                method: 'POST',
                body: values,
              });
              setBuildOpen(false);
              if (result?.jobId) await pollBuild(result.jobId);
            } catch (error) {
              message.error(error instanceof Error ? error.message : String(error));
            } finally {
              setBusy(null);
            }
          }}
        >
          <Form.Item name="name" label="镜像名" rules={[{ required: true, message: '必填' }]}>
            <Input placeholder="irix/mc" />
          </Form.Item>
          <Form.Item name="tag" label="Tag" rules={[{ required: true, message: '必填' }]}>
            <Input placeholder="1.0.0" />
          </Form.Item>
          <Form.Item name="dockerfile" label="Dockerfile 内容（可选）">
            <Input.TextArea rows={6} placeholder={'FROM eclipse-temurin:21-jre\nCOPY . /app'} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 构建进度 */}
      <Modal
        title="镜像构建进度"
        open={buildJob.open}
        onCancel={() => setBuildJob({ open: false, percent: 0 })}
        footer={<Button onClick={() => setBuildJob({ open: false, percent: 0 })}>关闭</Button>}
        destroyOnHidden
      >
        <Progress
          percent={buildJob.percent}
          status={buildJob.status === 'failed' ? 'exception' : buildJob.status === 'done' ? 'success' : 'active'}
        />
        <JsonBlock value={buildJob.log} maxHeight={220} />
      </Modal>

      {/* 导入镜像 */}
      <Modal
        title="导入镜像"
        open={importOpen}
        onCancel={() => setImportOpen(false)}
        onOk={() => importForm.submit()}
        okText="导入"
        cancelText="取消"
        confirmLoading={busy === 'import'}
        destroyOnHidden
      >
        <Form
          form={importForm}
          layout="vertical"
          onFinish={async (values) => {
            const ok = await run('import', '/api/image/import', {
              method: 'POST',
              body: values,
              success: '镜像已导入',
            });
            if (ok) setImportOpen(false);
          }}
        >
          <Form.Item
            name="fileName"
            label="同步区归档文件名"
            rules={[{ required: true, message: '必填' }]}
          >
            <Input placeholder="image.tar" />
          </Form.Item>
          <Form.Item name="name" label="导入后的镜像名" rules={[{ required: true, message: '必填' }]}>
            <Input placeholder="irix/mc:1.0.0" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );

  async function createContainer(values: CreateValues) {
    const body = {
      name: values.name?.trim() || undefined,
      image: values.image.trim(),
      command: values.command?.trim() || undefined,
      workdir: values.workdir?.trim() || undefined,
      ports: toList(values.ports),
      volumes: toList(values.volumes),
      env: toEnv(values.env),
      restartPolicy: values.restartPolicy,
      memoryLimitMb: values.memoryMb || undefined,
      cpus: values.cpus || undefined,
    };
    const ok = await run('container:create', '/api/container/create', {
      method: 'POST',
      body,
      success: '容器已创建',
    });
    if (ok) {
      setCreateOpen(false);
      form.resetFields();
    }
  }

  async function runExec() {
    if (!exec.command.trim()) {
      message.warning('请输入命令');
      return;
    }
    setExec((prev) => ({ ...prev, running: true }));
    try {
      const output = await callIrix<string>(
        `/api/container/${encodeURIComponent(exec.id)}/exec`,
        { method: 'POST', body: { command: exec.command } },
      );
      setExec((prev) => ({ ...prev, output: output ?? '', running: false }));
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      setExec((prev) => ({ ...prev, running: false }));
    }
  }

  async function runArchiveCreate(values: { path: string; archive?: string }) {
    setBusy('archive:create');
    try {
      const result = await callIrix<{ path?: string }>('/api/container/archive', {
        method: 'POST',
        body: values,
      });
      message.success(`归档已创建：${result?.path ?? ''}`);
      archiveForm.resetFields();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  }

  async function runRestoreArchive(values: { file: string; destPath: string }) {
    setBusy('archive:restore');
    try {
      await callIrix('/api/container/archive/restore', { method: 'POST', body: values });
      message.success('归档已恢复');
      restoreForm.resetFields();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  }
}
