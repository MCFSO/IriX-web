'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import { PlayCircleOutlined, ReloadOutlined, StopOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import LogPanel from '@/components/LogPanel';
import FileUploadButton from '@/components/FileUploadButton';
import { callIrix } from '@/lib/irix/browser';
import type { IrixFrpStatus, IrixFrpTunnel } from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type Props = {
  status?: IrixFrpStatus | null;
  error?: string;
};

type CreateValues = {
  name: string;
  provider: 'self' | 'openfrp' | 'sakura';
  config: string;
};

export default function FrpView({ status, error }: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<CreateValues>();
  const [provider, setProvider] = useState<CreateValues['provider']>('openfrp');
  const [logs, setLogs] = useState<{ open: boolean; id: string; name: string }>({
    open: false,
    id: '',
    name: '',
  });

  const tunnels = status?.tunnels ?? [];
  const binary = status?.binary;

  const run = async (
    key: string,
    path: string,
    method: 'POST' | 'DELETE',
    success: string,
  ) => {
    setBusy(key);
    try {
      await callIrix(path, { method });
      message.success(success);
      router.refresh();
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const columns: TableProps<IrixFrpTunnel>['columns'] = [
    {
      title: '隧道',
      dataIndex: 'name',
      render: (_: unknown, record) => (
        <div style={{ lineHeight: 1.35 }}>
          <div style={{ fontWeight: 550 }}>{record.name || record.id}</div>
          <div style={{ fontSize: 12, color: token.colorTextTertiary }}>{record.id}</div>
        </div>
      ),
    },
    {
      title: '服务商',
      dataIndex: 'provider',
      width: 110,
      render: (value?: string) => (
        <Tag variant="outlined" style={{ marginInlineEnd: 0 }}>
          {value || '—'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (value?: string) => (
        <Tag
          color={value === 'running' ? 'success' : value === 'stopped' ? 'default' : 'processing'}
          style={{ marginInlineEnd: 0 }}
        >
          {value || '—'}
        </Tag>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 210,
      align: 'right',
      render: (_: unknown, record) => {
        const id = record.id ?? '';
        const running = record.status === 'running';
        return (
          <Space size={4}>
            <Button
              size="small"
              icon={running ? <StopOutlined /> : <PlayCircleOutlined />}
              loading={busy === `toggle:${id}`}
              onClick={() =>
                void run(
                  `toggle:${id}`,
                  `/api/frp/tunnels/${encodeURIComponent(id)}/${running ? 'stop' : 'start'}`,
                  'POST',
                  running ? '已停止' : '已启动',
                )
              }
            >
              {running ? '停止' : '启动'}
            </Button>
            <Button
              size="small"
              onClick={() => setLogs({ open: true, id, name: record.name ?? id })}
            >
              日志
            </Button>
            <Popconfirm
              title="删除这条隧道？"
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() =>
                void run(`rm:${id}`, `/api/frp/tunnels/${encodeURIComponent(id)}`, 'DELETE', '已删除')
              }
            >
              <Button size="small" danger loading={busy === `rm:${id}`}>
                删除
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="FRP 隧道"
        description="frpc 隧道管理：自建服务端或 OpenFRP / SakuraFrp 节点。"
        extra={
          <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
            刷新
          </Button>
        }
      />

      {error && (
        <Alert type="error" showIcon message="FRP 状态获取失败" description={error} style={{ marginBottom: 16 }} />
      )}

      <Card size="small" title="frpc 客户端" style={{ marginBottom: 16 }}>
        <Flex justify="space-between" align="center" gap={12} wrap>
          <Descriptions column={1} size="small" colon={false} style={{ minWidth: 280 }}>
            <Descriptions.Item label="状态">
              {binary?.present ? (
                <Tag color="success" style={{ marginInlineEnd: 0 }}>
                  已就绪
                </Tag>
              ) : (
                <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                  未上传
                </Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="版本">{binary?.version || '—'}</Descriptions.Item>
            <Descriptions.Item label="路径">
              <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{binary?.path || '—'}</span>
            </Descriptions.Item>
          </Descriptions>
          <FileUploadButton
            endpoint="/api/frp/binary"
            label={binary?.present ? '替换 frpc 二进制' : '上传 frpc 二进制'}
            size="middle"
            onDone={() => router.refresh()}
          />
        </Flex>
      </Card>

      <Card
        title={`隧道 (${tunnels.length})`}
        styles={{ body: { padding: 0 } }}
        extra={
          <Button type="primary" onClick={() => setCreateOpen(true)}>
            创建隧道
          </Button>
        }
      >
        <Table<IrixFrpTunnel>
          rowKey={(record) => record.id ?? ''}
          size="middle"
          columns={columns}
          dataSource={tunnels}
          pagination={false}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有隧道" />,
          }}
        />
      </Card>

      <Modal
        title="创建 FRP 隧道"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        okText="创建并启动"
        cancelText="取消"
        confirmLoading={busy === 'create'}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ provider: 'openfrp' }}
          onFinish={async (values) => {
            let config: Record<string, unknown>;
            if (values.provider === 'self') {
              config = { toml: values.config };
            } else {
              try {
                config = JSON.parse(values.config) as Record<string, unknown>;
              } catch {
                message.error('配置必须是合法 JSON');
                return;
              }
            }
            setBusy('create');
            try {
              const result = await callIrix<{ tunnelId?: string }>('/api/frp/tunnels', {
                method: 'POST',
                body: { name: values.name, provider: values.provider, config },
              });
              message.success(`隧道已创建：${result?.tunnelId ?? ''}`);
              setCreateOpen(false);
              form.resetFields();
              router.refresh();
            } catch (err) {
              message.error(err instanceof Error ? err.message : String(err));
            } finally {
              setBusy(null);
            }
          }}
        >
          <Form.Item name="name" label="隧道名称" rules={[{ required: true, message: '必填' }]}>
            <Input placeholder="mc-25565" />
          </Form.Item>
          <Form.Item name="provider" label="服务商" rules={[{ required: true }]}>
            <Select
              onChange={(value) => setProvider(value)}
              options={[
                { value: 'openfrp', label: 'OpenFRP' },
                { value: 'sakura', label: 'SakuraFrp' },
                { value: 'self', label: '自建服务端（frpc.toml）' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="config"
            label={provider === 'self' ? 'frpc.toml 配置' : '配置 JSON'}
            rules={[{ required: true, message: '必填' }]}
            extra={
              provider === 'self'
                ? '完整的 frpc 配置文本'
                : '例如 {"node":"香港-1","localPort":25565,"type":"tcp"}'
            }
          >
            <Input.TextArea
              rows={7}
              style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}
              placeholder={
                provider === 'self'
                  ? '[common]\nserver_addr = "frp.example.com"\nserver_port = 7000'
                  : '{"node":"香港-1","localPort":25565,"type":"tcp"}'
              }
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`隧道日志 · ${logs.name}`}
        open={logs.open}
        onCancel={() => setLogs({ open: false, id: '', name: '' })}
        width={820}
        footer={<Button onClick={() => setLogs({ open: false, id: '', name: '' })}>关闭</Button>}
        destroyOnHidden
      >
        {logs.open && (
          <LogPanel
            endpoint={`/api/frp/tunnels/${encodeURIComponent(logs.id)}/logs`}
            query={{ tail: 100 }}
            height={420}
            hint="tail 单位为 KB，默认 100"
          />
        )}
      </Modal>

      <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12 }}>
        <Text code>frpc</Text> 二进制由节点本地执行；上传后后端会自动赋予可执行权限（非 Windows）。
      </Paragraph>
    </>
  );
}
