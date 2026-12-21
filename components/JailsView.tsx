'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Dropdown,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { TableProps } from 'antd';
import {
  FolderOutlined,
  MoreOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  StopOutlined,
} from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import LogPanel from '@/components/LogPanel';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp } from '@/lib/format';
import type {
  IrixBastilleRelease,
  IrixForward,
  IrixJail,
  IrixJailFile,
} from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type Props = {
  releases: IrixBastilleRelease[];
  jails: IrixJail[];
  forwards: IrixForward[];
  errors: string[];
};

export default function JailsView({ releases, jails, forwards, errors }: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm<{ name: string; release?: string; type?: string }>();
  const [consoleInfo, setConsoleInfo] = useState<{ open: boolean; name: string }>({ open: false, name: '' });
  const [cmd, setCmd] = useState<{ open: boolean; name: string; command: string; output: string; running: boolean }>(
    { open: false, name: '', command: '', output: '', running: false },
  );
  const [files, setFiles] = useState<{
    open: boolean;
    name: string;
    path: string;
    items: IrixJailFile[];
    loading: boolean;
    content?: string;
    contentPath?: string;
  }>({ open: false, name: '', path: '/', items: [], loading: false });
  const [forwardForm] = Form.useForm<{ jail: string; proto: string; hostPort: number; jailPort: number }>();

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

  const loadFiles = useCallback(
    async (name: string, path: string) => {
      setFiles((prev) => ({ ...prev, open: true, name, path, loading: true, content: undefined }));
      try {
        const result = await callIrix<{ items?: IrixJailFile[] }>(
          `/api/bastille/jails/${encodeURIComponent(name)}/files`,
          { query: { path, page: 1, page_size: 100 } },
        );
        setFiles((prev) => ({ ...prev, open: true, name, path, loading: false, items: result?.items ?? [] }));
      } catch (error) {
        setFiles((prev) => ({ ...prev, loading: false, items: [] }));
        message.error(error instanceof Error ? error.message : String(error));
      }
    },
    [message],
  );

  const readFile = async (name: string, path: string) => {
    try {
      const content = await callIrix<string>(
        `/api/bastille/jails/${encodeURIComponent(name)}/files/content`,
        { query: { path } },
      );
      setFiles((prev) => ({ ...prev, content: content ?? '', contentPath: path }));
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    }
  };

  const columns: TableProps<IrixJail>['columns'] = [
    {
      title: 'Jail',
      dataIndex: 'name',
      render: (name?: string) => (
        <a onClick={() => name && setConsoleInfo({ open: true, name })}>
          <span style={{ fontWeight: 550 }}>{name}</span>
        </a>
      ),
    },
    { title: '发行版', dataIndex: 'release', width: 130 },
    {
      title: '状态',
      dataIndex: 'state',
      width: 110,
      render: (state?: string, record?: IrixJail) => {
        const value = (state ?? record?.status ?? '').toLowerCase();
        const running = value.includes('run') || value.includes('up');
        return (
          <Tag color={running ? 'success' : 'default'} style={{ marginInlineEnd: 0 }}>
            {state || record?.status || '—'}
          </Tag>
        );
      },
    },
    {
      title: '端口',
      dataIndex: 'ports',
      width: 150,
      render: (ports?: string[] | string) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {Array.isArray(ports) ? ports.join(', ') || '—' : ports || '—'}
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
      width: 116,
      align: 'right',
      render: (_: unknown, record) => {
        const name = record.name ?? '';
        const running = `${record.state ?? record.status ?? ''}`.toLowerCase().includes('run');
        return (
          <Space size={2}>
            <Tooltip title={running ? '停止' : '启动'}>
              <Button
                type="text"
                size="small"
                aria-label={running ? '停止' : '启动'}
                icon={running ? <StopOutlined /> : <PlayCircleOutlined />}
                loading={busy === `toggle:${name}`}
                onClick={() =>
                  void run(
                    `toggle:${name}`,
                    `/api/bastille/jails/${encodeURIComponent(name)}/${running ? 'stop' : 'start'}`,
                    { method: 'POST', success: running ? '已停止' : '已启动' },
                  )
                }
              />
            </Tooltip>
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{
                items: [
                  { key: 'restart', label: '重启' },
                  { key: 'console', label: '控制台' },
                  { key: 'cmd', label: '执行命令' },
                  { key: 'files', label: '文件管理' },
                  { type: 'divider' as const },
                  { key: 'destroy', label: '销毁 jail', danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === 'restart') {
                    void run(
                      `restart:${name}`,
                      `/api/bastille/jails/${encodeURIComponent(name)}/restart`,
                      { method: 'POST', success: '已重启' },
                    );
                  } else if (key === 'console') {
                    setConsoleInfo({ open: true, name });
                  } else if (key === 'cmd') {
                    setCmd({ open: true, name, command: '', output: '', running: false });
                  } else if (key === 'files') {
                    void loadFiles(name, '/');
                  } else if (key === 'destroy') {
                    Modal.confirm({
                      title: `销毁 jail ${name}？`,
                      content: '不可恢复。',
                      okText: '销毁',
                      okButtonProps: { danger: true },
                      cancelText: '取消',
                      onOk: () =>
                        run(
                          `destroy:${name}`,
                          `/api/bastille/jails/${encodeURIComponent(name)}/destroy`,
                          { method: 'POST', query: { force: '1' }, success: '已销毁' },
                        ),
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

  return (
    <>
      <PageHeader
        title="Jail"
        description="Bastille 管理的 FreeBSD jail：生命周期、控制台、文件与端口转发。"
        extra={
          <Space>
            <Button type="primary" onClick={() => setCreateOpen(true)}>
              创建 jail
            </Button>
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
          message="部分 Bastille 数据获取失败"
          description={errors.join('；')}
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <Card title={`Jail 列表 (${jails.length})`} styles={{ body: { padding: 0 } }}>
            <Table<IrixJail>
              rowKey={(record) => record.name ?? ''}
              size="middle"
              columns={columns}
              dataSource={jails}
              pagination={false}
              scroll={{ x: 'max-content' }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="还没有 jail，先确认 Bastille 已 bootstrap"
                  />
                ),
              }}
            />
          </Card>

          <Card
            title={`端口转发 (${forwards.length})`}
            style={{ marginTop: 16 }}
            styles={{ body: { padding: 0 } }}
          >
            <Table<IrixForward>
              rowKey={(record) => `${record.jail}-${record.proto}-${record.hostPort}-${record.jailPort}`}
              size="small"
              pagination={false}
              dataSource={forwards}
              columns={[
                { title: 'Jail', dataIndex: 'jail', width: 160 },
                { title: '协议', dataIndex: 'proto', width: 90 },
                {
                  title: '宿主端口 → Jail 端口',
                  key: 'ports',
                  render: (_: unknown, record) => (
                    <span className="tnum">
                      {record.hostPort} → {record.jailPort}
                    </span>
                  ),
                },
                {
                  title: '',
                  key: 'ops',
                  width: 90,
                  align: 'right',
                  render: (_: unknown, record) => (
                    <Popconfirm
                      title="删除这条转发？"
                      okText="删除"
                      cancelText="取消"
                      okButtonProps={{ danger: true }}
                      onConfirm={() =>
                        void run(
                          `rdr:${record.jail}:${record.hostPort}`,
                          '/api/bastille/rdr',
                          {
                            method: 'DELETE',
                            body: {
                              jail: record.jail,
                              proto: record.proto,
                              hostPort: record.hostPort,
                              jailPort: record.jailPort,
                            },
                            success: '已删除',
                          },
                        )
                      }
                    >
                      <Button size="small" danger>
                        删除
                      </Button>
                    </Popconfirm>
                  ),
                },
              ]}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有端口转发" /> }}
            />
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card title="已引导发行版" style={{ marginBottom: 16 }}>
            {releases.length ? (
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {releases.map((release) => (
                  <Flex key={`${release.name}-${release.version}`} justify="space-between" gap={8}>
                    <span>
                      <Text strong>{release.name}</Text>{' '}
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {release.version}
                      </Text>
                    </span>
                    <Text className="tnum" type="secondary" style={{ fontSize: 12 }}>
                      {formatBytes(release.sizeBytes)}
                    </Text>
                  </Flex>
                ))}
              </Space>
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有 bootstrap 任何发行版" />
            )}
          </Card>

          <Card title="添加端口转发">
            <Form
              form={forwardForm}
              layout="vertical"
              initialValues={{ proto: 'tcp' }}
              onFinish={async (values) => {
                const ok = await run('rdr:add', '/api/bastille/rdr', {
                  method: 'POST',
                  body: values,
                  success: '已添加',
                });
                if (ok) forwardForm.resetFields();
              }}
            >
              <Form.Item name="jail" label="Jail" rules={[{ required: true, message: '必填' }]}>
                <Select
                  showSearch
                  options={jails.map((jail) => ({ value: jail.name ?? '', label: jail.name ?? '' }))}
                  placeholder="选择 jail"
                />
              </Form.Item>
              <Form.Item name="proto" label="协议" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'tcp', label: 'TCP' },
                    { value: 'udp', label: 'UDP' },
                  ]}
                />
              </Form.Item>
              <Row gutter={8}>
                <Col span={12}>
                  <Form.Item name="hostPort" label="宿主端口" rules={[{ required: true }]}>
                    <InputNumber min={1} max={65535} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="jailPort" label="Jail 端口" rules={[{ required: true }]}>
                    <InputNumber min={1} max={65535} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
              <Button type="primary" htmlType="submit" block loading={busy === 'rdr:add'}>
                添加转发
              </Button>
            </Form>
          </Card>
        </Col>
      </Row>

      {/* 创建 jail */}
      <Modal
        title="创建 jail"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => createForm.submit()}
        okText="创建"
        cancelText="取消"
        confirmLoading={busy === 'create'}
        destroyOnHidden
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{ type: 'thin' }}
          onFinish={async (values) => {
            const ok = await run('create', '/api/bastille/jails/create', {
              method: 'POST',
              body: values,
              success: 'jail 已创建',
            });
            if (ok) {
              setCreateOpen(false);
              createForm.resetFields();
            }
          }}
        >
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '必填' }, { pattern: /^(?!\d+$).+$/, message: '不能是纯数字' }]}
          >
            <Input placeholder="mc-jail" />
          </Form.Item>
          <Form.Item name="release" label="发行版">
            <Select
              allowClear
              placeholder="默认使用最新"
              options={releases.map((release) => ({
                value: `${release.name}-${release.version}`,
                label: `${release.name} ${release.version ?? ''}`.trim(),
              }))}
            />
          </Form.Item>
          <Form.Item name="type" label="类型">
            <Select
              options={['thin', 'thick', 'clone', 'empty', 'linux'].map((value) => ({ value, label: value }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 控制台 */}
      <Modal
        title={`Jail 控制台 · ${consoleInfo.name}`}
        open={consoleInfo.open}
        onCancel={() => setConsoleInfo({ open: false, name: '' })}
        width={820}
        footer={<Button onClick={() => setConsoleInfo({ open: false, name: '' })}>关闭</Button>}
        destroyOnHidden
      >
        {consoleInfo.open && (
          <LogPanel
            endpoint={`/api/bastille/jails/${encodeURIComponent(consoleInfo.name)}/console`}
            query={{ tail: 200 }}
            height={420}
            hint="默认取最后 200 行"
          />
        )}
      </Modal>

      {/* 执行命令 */}
      <Modal
        title={`在 ${cmd.name} 内执行命令`}
        open={cmd.open}
        onCancel={() => setCmd({ open: false, name: '', command: '', output: '', running: false })}
        onOk={async () => {
          if (!cmd.command.trim()) {
            message.warning('请输入命令');
            return;
          }
          setCmd((prev) => ({ ...prev, running: true }));
          try {
            const output = await callIrix<string>(
              `/api/bastille/jails/${encodeURIComponent(cmd.name)}/cmd`,
              { method: 'POST', body: { command: cmd.command } },
            );
            setCmd((prev) => ({ ...prev, output: output ?? '', running: false }));
          } catch (error) {
            message.error(error instanceof Error ? error.message : String(error));
            setCmd((prev) => ({ ...prev, running: false }));
          }
        }}
        okText="执行"
        cancelText="关闭"
        confirmLoading={cmd.running}
        width={740}
        destroyOnHidden
      >
        <Input.TextArea
          rows={2}
          value={cmd.command}
          onChange={(event) => setCmd((prev) => ({ ...prev, command: event.target.value }))}
          placeholder="例如 uname -a（经 sh -c 包装）"
        />
        {cmd.output && (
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
            {cmd.output}
          </pre>
        )}
      </Modal>

      {/* 文件浏览 */}
      <Modal
        title={`Jail 文件 · ${files.name} ${files.path}`}
        open={files.open}
        onCancel={() => setFiles({ open: false, name: '', path: '/', items: [], loading: false })}
        width={820}
        footer={<Button onClick={() => setFiles({ open: false, name: '', path: '/', items: [], loading: false })}>关闭</Button>}
        destroyOnHidden
      >
        <Space size={8} style={{ marginBottom: 10 }} wrap>
          <Button size="small" disabled={files.path === '/'} onClick={() => void loadFiles(files.name, '/')}>
            根目录
          </Button>
          <Button
            size="small"
            disabled={files.path === '/'}
            onClick={() => {
              const trimmed = files.path.replace(/\/+$/, '');
              const index = trimmed.lastIndexOf('/');
              void loadFiles(files.name, index <= 0 ? '/' : trimmed.slice(0, index));
            }}
          >
            上级
          </Button>
          <Button size="small" icon={<ReloadOutlined />} onClick={() => void loadFiles(files.name, files.path)}>
            刷新
          </Button>
        </Space>

        <Table<IrixJailFile>
          rowKey={(record) => record.path ?? record.name ?? ''}
          size="small"
          loading={files.loading}
          pagination={false}
          dataSource={files.items}
          scroll={{ x: 'max-content' }}
          columns={[
            {
              title: '名称',
              dataIndex: 'name',
              render: (_: unknown, record) => {
                const isDir = record.isDir;
                return isDir ? (
                  <a onClick={() => void loadFiles(files.name, record.path ?? files.path)}>
                    <FolderOutlined /> {record.name}
                  </a>
                ) : (
                  <a onClick={() => void readFile(files.name, record.path ?? '')}>{record.name}</a>
                );
              },
            },
            {
              title: '大小',
              dataIndex: 'size',
              width: 100,
              align: 'right',
              render: (value?: number, record?: IrixJailFile) =>
                record?.isDir ? '—' : <span className="tnum">{formatBytes(value)}</span>,
            },
            {
              title: '修改时间',
              dataIndex: 'mtime',
              width: 170,
              render: (value?: number | string) => (
                <span className="tnum" style={{ fontSize: 12 }}>
                  {formatTimestamp(value)}
                </span>
              ),
            },
          ]}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="目录为空" /> }}
        />

        {files.content !== undefined && (
          <div style={{ marginTop: 12 }}>
            <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 4 }}>
              {files.contentPath}
            </Paragraph>
            <pre
              style={{
                margin: 0,
                padding: 12,
                maxHeight: 240,
                overflow: 'auto',
                borderRadius: 10,
                background: '#0b0b0f',
                color: '#d7d7e0',
                fontSize: 12,
              }}
            >
              {files.content || '（空文件）'}
            </pre>
          </div>
        )}
      </Modal>
    </>
  );
}

