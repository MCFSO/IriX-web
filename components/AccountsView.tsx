'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Drawer,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import {
  DeleteOutlined,
  KeyOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import { callIrix } from '@/lib/irix/browser';
import { formatTimestamp } from '@/lib/format';
import type { IrixAccountSummary, IrixPermGroup } from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type AccountsViewProps = {
  accounts: IrixAccountSummary[];
  catalog: IrixPermGroup[];
  self?: string;
  isAdmin: boolean;
  error?: string;
};

export default function AccountsView({ accounts, catalog, self, isAdmin, error }: AccountsViewProps) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [busy, setBusy] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm<{ username: string; password: string; isAdmin: boolean }>();
  const [passwordOpen, setPasswordOpen] = useState<{ open: boolean; username: string }>({
    open: false,
    username: '',
  });
  const [passwordForm] = Form.useForm<{ newPassword: string }>();
  const [selfPasswordForm] = Form.useForm<{ oldPassword: string; newPassword: string }>();
  const [permTarget, setPermTarget] = useState<string | null>(null);
  const [permState, setPermState] = useState<Record<string, boolean>>({});

  const run = async (
    key: string,
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      query?: Record<string, string | number | undefined>;
      body?: unknown;
      success: string;
      refresh?: boolean;
    },
  ) => {
    setBusy(key);
    try {
      const result = await callIrix(path, {
        method: options.method,
        query: options.query,
        body: options.body,
      });
      message.success(options.success);
      if (options.refresh !== false) router.refresh();
      return result;
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const updatePermissions = async (
    username: string,
    body: Record<string, unknown>,
    key: string,
  ) => {
    const result = await run(key, '/api/accounts/permissions', {
      method: 'PUT',
      body: { username, ...body },
      success: '权限已更新',
      refresh: false,
    });
    if (result && typeof result === 'object') {
      setPermState(result as Record<string, boolean>);
    }
  };

  const columns: TableProps<IrixAccountSummary>['columns'] = [
    {
      title: '用户名',
      dataIndex: 'username',
      render: (username: string) => (
        <Space size={6}>
          <span style={{ fontWeight: 550 }}>{username}</span>
          {username === self && (
            <Tag color="processing" style={{ marginInlineEnd: 0 }}>
              当前
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '类型',
      dataIndex: 'isAdmin',
      width: 110,
      render: (isAdmin?: boolean) =>
        isAdmin ? (
          <Tag color="gold" style={{ marginInlineEnd: 0 }}>
            管理员
          </Tag>
        ) : (
          <Tag style={{ marginInlineEnd: 0 }}>普通账户</Tag>
        ),
    },
    {
      title: '设备策略',
      dataIndex: 'devicePolicy',
      width: 130,
      render: (policy?: string) => (
        <Tag variant="outlined" style={{ marginInlineEnd: 0 }}>
          {policy || '—'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 170,
      render: (value?: number) => (
        <span className="tnum" style={{ fontSize: 12 }}>
          {formatTimestamp(value)}
        </span>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 120,
      align: 'right',
      render: (_: unknown, record) => (
        <Space size={2}>
          <Tooltip
            title={
              record.isAdmin
                ? '管理员账户不受端点开关限制'
                : isAdmin
                  ? '编辑端点权限'
                  : '需要管理员身份'
            }
          >
            <Button
              type="text"
              size="small"
              aria-label="端点权限"
              icon={<SafetyOutlined />}
              disabled={Boolean(record.isAdmin) || !isAdmin}
              onClick={() => {
                setPermTarget(record.username);
                setPermState({});
              }}
            />
          </Tooltip>
          <Tooltip title={isAdmin ? '重置密码' : '需要管理员身份'}>
            <Button
              type="text"
              size="small"
              aria-label="重置密码"
              icon={<KeyOutlined />}
              disabled={!isAdmin}
              onClick={() => {
                setPasswordOpen({ open: true, username: record.username });
                passwordForm.resetFields();
              }}
            />
          </Tooltip>
          <Popconfirm
            title={`删除账户 ${record.username}？`}
            description="会连带删除其全部会话，不可恢复。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            disabled={record.username === self || !isAdmin}
            onConfirm={() =>
              void run(`delete:${record.username}`, '/api/accounts', {
                method: 'DELETE',
                query: { username: record.username },
                success: '账户已删除',
              })
            }
          >
            <Tooltip
              title={
                record.username === self
                  ? '不能删除当前登录账户'
                  : isAdmin
                    ? '删除账户'
                    : '需要管理员身份'
              }
            >
              <Button
                type="text"
                size="small"
                danger
                aria-label="删除账户"
                icon={<DeleteOutlined />}
                disabled={record.username === self || !isAdmin}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const permGroups = catalog.length ? catalog : [];

  return (
    <>
      <PageHeader
        title="账户"
        description="账户 CRUD、端点级权限开关与密码管理（全部走节点自带的账户体系）。"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              disabled={!isAdmin}
              onClick={() => setCreateOpen(true)}
            >
              新建账户
            </Button>
          </Space>
        }
      />

      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="账户列表不可用"
          description={`${error}（账户管理需要管理员身份）`}
        />
      )}

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <Card title={`账户列表 (${accounts.length})`} styles={{ body: { padding: 0 } }}>
            <Table<IrixAccountSummary>
              rowKey="username"
              size="middle"
              columns={columns}
              dataSource={accounts}
              pagination={false}
              scroll={{ x: 'max-content' }}
            />
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card title="修改我的密码">
            <Form
              form={selfPasswordForm}
              layout="vertical"
              onFinish={async (values) => {
                const ok = await run('self-password', '/api/accounts/password', {
                  method: 'PUT',
                  body: { oldPassword: values.oldPassword, newPassword: values.newPassword },
                  success: '密码已修改',
                  refresh: false,
                });
                if (ok) selfPasswordForm.resetFields();
              }}
            >
              <Form.Item
                name="oldPassword"
                label="当前密码"
                rules={[{ required: true, message: '必填' }]}
              >
                <Input.Password placeholder="当前密码" autoComplete="current-password" />
              </Form.Item>
              <Form.Item
                name="newPassword"
                label="新密码"
                rules={[
                  { required: true, message: '必填' },
                  { min: 8, message: '至少 8 位' },
                ]}
              >
                <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
              </Form.Item>
              <Button type="primary" htmlType="submit" block loading={busy === 'self-password'}>
                修改密码
              </Button>
            </Form>
          </Card>

          <Card title="权限模型" style={{ marginTop: 16 }}>
            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="管理员">不受端点开关限制，全量放行</Descriptions.Item>
              <Descriptions.Item label="普通账户">按端点白名单放行，未开启即拒绝</Descriptions.Item>
              <Descriptions.Item label="开关粒度">
                <Text code>方法 + 路径</Text>，例如 <Text code>GET /api/instance</Text>
              </Descriptions.Item>
              <Descriptions.Item label="读取接口">
                <Text type="warning">该版本未提供</Text>，见下方说明
              </Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
      </Row>

      {/* 新建账户 */}
      <Modal
        title="新建账户"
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
          initialValues={{ isAdmin: false }}
          onFinish={async (values) => {
            const ok = await run('create', '/api/accounts', {
              method: 'POST',
              body: values,
              success: '账户已创建',
            });
            if (ok) {
              setCreateOpen(false);
              createForm.resetFields();
            }
          }}
        >
          <Form.Item
            name="username"
            label="用户名"
            rules={[
              { required: true, message: '必填' },
              { pattern: /^[A-Za-z0-9_-]{1,64}$/, message: '1-64 位字母/数字/下划线/连字符' },
            ]}
          >
            <Input placeholder="operator" />
          </Form.Item>
          <Form.Item
            name="password"
            label="初始密码"
            rules={[
              { required: true, message: '必填' },
              { min: 8, message: '至少 8 位' },
            ]}
          >
            <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="isAdmin" label="管理员" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      {/* 管理员改他人密码 */}
      <Modal
        title={`修改 ${passwordOpen.username} 的密码`}
        open={passwordOpen.open}
        onCancel={() => setPasswordOpen({ open: false, username: '' })}
        onOk={() => passwordForm.submit()}
        okText="修改"
        cancelText="取消"
        confirmLoading={busy === 'admin-password'}
        destroyOnHidden
      >
        <Form
          form={passwordForm}
          layout="vertical"
          onFinish={async (values) => {
            const ok = await run('admin-password', '/api/accounts/password', {
              method: 'PUT',
              body: { username: passwordOpen.username, newPassword: values.newPassword },
              success: '密码已重置',
              refresh: false,
            });
            if (ok) setPasswordOpen({ open: false, username: '' });
          }}
        >
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '必填' },
              { min: 8, message: '至少 8 位' },
            ]}
          >
            <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 端点权限 */}
      <Drawer
        title={`端点权限 · ${permTarget ?? ''}`}
        open={permTarget !== null}
        onClose={() => setPermTarget(null)}
        width={620}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="未点亮 = 未显式授权"
          description="该版本节点没有「读取某账户当前权限」的接口，所以开关默认显示为关闭；点开后会立刻 PUT 到节点，并以返回值回填真实状态。"
        />
        <Paragraph type="secondary" style={{ fontSize: 12 }}>
          按组批量：调用 <Text code>{'{username, group, enabled}'}</Text>；单条：
          <Text code>{'{username, permissions:{key:bool}}'}</Text>。管理员账户不受限制，无法编辑。
        </Paragraph>

        <Collapse
          size="small"
          items={permGroups.map((group) => {
            const enabledCount = group.entries.filter((entry) => permState[entry.key]).length;
            return {
              key: group.name,
              label: (
                <Flex justify="space-between" align="center" gap={8}>
                  <span>
                    {group.name}
                    <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                      {enabledCount}/{group.entries.length} 已开
                    </Text>
                  </span>
                  <Space size={4} onClick={(event) => event.stopPropagation()}>
                    <Button
                      size="small"
                      loading={busy === `group:${group.name}:on`}
                      onClick={() =>
                        void updatePermissions(
                          permTarget ?? '',
                          { group: group.name, enabled: true },
                          `group:${group.name}:on`,
                        )
                      }
                    >
                      全开
                    </Button>
                    <Button
                      size="small"
                      loading={busy === `group:${group.name}:off`}
                      onClick={() =>
                        void updatePermissions(
                          permTarget ?? '',
                          { group: group.name, enabled: false },
                          `group:${group.name}:off`,
                        )
                      }
                    >
                      全关
                    </Button>
                  </Space>
                </Flex>
              ),
              children: (
                <Flex vertical gap={6}>
                  {group.entries.map((entry) => (
                    <Flex key={entry.key} justify="space-between" align="center" gap={8}>
                      <span style={{ minWidth: 0 }}>
                        <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{entry.key}</Text>
                        <div style={{ fontSize: 12, color: token.colorTextTertiary }}>
                          {entry.desc}
                        </div>
                      </span>
                      <Switch
                        size="small"
                        checked={Boolean(permState[entry.key])}
                        onChange={(checked) =>
                          void updatePermissions(
                            permTarget ?? '',
                            { permissions: { [entry.key]: checked } },
                            `perm:${entry.key}`,
                          )
                        }
                      />
                    </Flex>
                  ))}
                </Flex>
              ),
            };
          })}
        />
      </Drawer>
    </>
  );
}
