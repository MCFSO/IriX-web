'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Flex,
  Row,
  Space,
  Tag,
  Typography,
  theme,
} from 'antd';
import {
  ApiOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  CloudDownloadOutlined,
  ExperimentOutlined,
  LoginOutlined,
  LogoutOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import ConnectionNotice from '@/components/ConnectionNotice';
import { groupedEndpoints } from '@/lib/irix/endpoints';
import { callIrix } from '@/lib/irix/browser';
import { flushIrixActionAudit } from '@/lib/irix/action-log';
import { formatTimestamp, maskBaseUrl } from '@/lib/format';
import type { IrixAccount, IrixMode } from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

export type SettingsViewProps = {
  configured: boolean;
  apiBaseUrl: string;
  timeoutMs: number;
  secureCookie: boolean;
  wsEnabled: boolean;
  wsBaseUrl: string;
  sources: {
    apiBaseUrl: 'env' | 'file' | 'empty';
    timeoutMs: 'env' | 'file' | 'empty';
  };
  probe: { ok: boolean; latencyMs: number; mode?: IrixMode; error?: string };
  account: IrixAccount | null;
  hasSession: boolean;
};

const sourceLabel: Record<'env' | 'file' | 'empty', string> = {
  env: '环境变量',
  file: 'irix.config.ts',
  empty: '未设置',
};

const sourceColor: Record<'env' | 'file' | 'empty', string> = {
  env: 'blue',
  file: 'purple',
  empty: 'default',
};

const CONFIG_SNIPPET = `// irix.config.ts —— 想连哪个后端就改这里
const config: IrixConfig = {
  apiBaseUrl: 'https://irix.example.com',
  timeoutMs: 10000,
};`;

const ENV_SNIPPET = `# 环境变量优先于 irix.config.ts
IRIX_API_BASE_URL=https://irix.example.com
IRIX_TIMEOUT_MS=10000`;

const WORKER_SNIPPET = `# 部署到 Cloudflare Workers 后改连接目标
npx wrangler secret put IRIX_API_BASE_URL
npx wrangler deploy`;

export default function SettingsView(props: SettingsViewProps) {
  const {
    configured,
    apiBaseUrl,
    timeoutMs,
    secureCookie,
    wsEnabled,
    wsBaseUrl,
    sources,
    probe,
    account,
    hasSession,
  } = props;

  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [testing, setTesting] = useState(false);

  const testConnection = async () => {
    setTesting(true);
    const startedAt = performance.now();
    try {
      const mode = await callIrix<IrixMode>('/api/mode');
      message.success(
        `连接正常：${mode.mode} · v${mode.version} · ${mode.hostname}（${Math.round(
          performance.now() - startedAt,
        )} ms）`,
      );
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setTesting(false);
    }
  };

  const signOut = async () => {
    try {
      // 先把待上报的动作审计发完，再退出登录（否则队列会被归到下一个登录账户名下）。
      await flushIrixActionAudit().catch(() => undefined);
      await fetch('/api/session/logout', { method: 'POST' });
      message.success('已退出登录');
      router.push('/login');
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    }
  };

  if (!configured) {
    return (
      <>
        <PageHeader title="连接" description="配置 IriX-Node 地址后即可接管节点。" />
        <ConnectionNotice configured={false} />
        <Card title="可用的端点" style={{ marginTop: 16 }}>
          <EndpointList />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="连接"
        description="后端地址、凭据与端点清单。改配置不需要动业务代码。"
        extra={
          <Space>
            <Button icon={<ExperimentOutlined />} loading={testing} onClick={() => void testConnection()}>
              测试连接
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card
            title="连接状态"
            extra={
              probe.ok ? (
                <Tag color="success" style={{ marginInlineEnd: 0 }}>
                  <CheckCircleFilled /> 可用 · {probe.latencyMs} ms
                </Tag>
              ) : (
                <Tag color="error" style={{ marginInlineEnd: 0 }}>
                  <CloseCircleFilled /> 不可用
                </Tag>
              )
            }
          >
            {!probe.ok && (
              <Alert
                type="error"
                showIcon
                message="探测 /api/mode 失败"
                description={probe.error}
                style={{ marginBottom: 14 }}
              />
            )}

            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="后端地址">
                <Flex gap={8} align="center" wrap>
                  <Text code>{maskBaseUrl(apiBaseUrl)}</Text>
                  <Tag color={sourceColor[sources.apiBaseUrl]} style={{ marginInlineEnd: 0 }}>
                    {sourceLabel[sources.apiBaseUrl]}
                  </Tag>
                </Flex>
              </Descriptions.Item>
              <Descriptions.Item label="运行模式">
                {probe.mode ? (
                  <Space size={6} wrap>
                    <Tag color={probe.mode.mode === 'backend' ? 'purple' : 'blue'}>
                      {probe.mode.mode}
                    </Tag>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      v{probe.mode.version} · {probe.mode.hostname} · 节点时间{' '}
                      {formatTimestamp(probe.mode.time)}
                    </Text>
                  </Space>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              {probe.mode?.mode === 'backend' && (
                <Descriptions.Item label="已登记 Daemon">{probe.mode.daemons ?? 0} 台</Descriptions.Item>
              )}
              {probe.mode?.mode === 'daemon' && (
                <Descriptions.Item label="配对">
                  {probe.mode.pairing ? '已启用' : '未启用'}
                  {probe.mode.pairingRequired ? ' · 非内网登录需 X-Pair-Token' : ''}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="请求超时">{timeoutMs} ms</Descriptions.Item>
              <Descriptions.Item label="实时控制台">
                {wsEnabled ? (
                  <Space size={6} wrap>
                    <Tag color="success" style={{ marginInlineEnd: 0 }}>
                      WebSocket 已启用
                    </Tag>
                    <Text code style={{ fontSize: 12 }}>
                      {wsBaseUrl || '—'}
                    </Text>
                  </Space>
                ) : (
                  <Tag style={{ marginInlineEnd: 0 }}>已关闭（仅轮询）</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Cookie Secure">
                {secureCookie ? '开启（需 HTTPS）' : '关闭（可用于内网 HTTP）'}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="登录会话" style={{ marginTop: 16 }}>
            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="会话状态">
                {hasSession ? (
                  <Space size={6} wrap>
                    <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                      已登录
                    </Tag>
                    <Text>{account?.username ?? '未知用户'}</Text>
                    {account?.isAdmin && <Tag color="gold">管理员</Tag>}
                  </Space>
                ) : (
                  <Space size={8}>
                    <Text type="secondary">未登录，控制台不可用</Text>
                    <Link href="/login">
                      <Button size="small" icon={<LoginOutlined />}>
                        去登录
                      </Button>
                    </Link>
                  </Space>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="令牌存储">
                httpOnly Cookie <Text code>irix_session</Text>（浏览器脚本不可读）
              </Descriptions.Item>
            </Descriptions>

            <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 4 }}>
              所有数据请求都由服务端带令牌转发，浏览器不会直接接触 IriX-Node 的凭证。
            </Paragraph>

            {hasSession && (
              <Button danger icon={<LogoutOutlined />} onClick={() => void signOut()}>
                退出登录
              </Button>
            )}
          </Card>

          <Card title="可用的端点" style={{ marginTop: 16 }}>
            <EndpointList />
            <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>
              新增功能时先在 <Text code>lib/irix/endpoints.ts</Text> 登记路径，BFF 只放行登记过的端点。
            </Paragraph>
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Card title="换后端只需要改这里的配置">
            <Text strong>1. 改配置文件</Text>
            <pre style={preStyle(token.colorFillQuaternary, token.colorTextSecondary)}>{CONFIG_SNIPPET}</pre>

            <Text strong style={{ display: 'block', marginTop: 16 }}>
              2. 或者用环境变量（优先级更高）
            </Text>
            <pre style={preStyle(token.colorFillQuaternary, token.colorTextSecondary)}>{ENV_SNIPPET}</pre>

            <Text strong style={{ display: 'block', marginTop: 16 }}>
              3. Cloudflare Workers 运行时改连接
            </Text>
            <pre style={preStyle(token.colorFillQuaternary, token.colorTextSecondary)}>{WORKER_SNIPPET}</pre>

            <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>
              <ApiOutlined /> 浏览器只访问本站的 <Text code>/api/irix/*</Text>，由服务端注入
              <Text code> Authorization</Text>，所以后端无需配置 CORS。
            </Paragraph>
            <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 8, marginBottom: 0 }}>
              实时控制台例外：WebSocket 无法在浏览器里加请求头，节点只对该端点放行
              <Text code> ?token=</Text>，因此浏览器会直连节点。设
              <Text code> IRIX_CONSOLE_WS=0</Text> 可关闭该通道并回退轮询；跨域/隧道场景还可用
              <Text code> IRIX_WS_BASE_URL</Text> 单独指定 WS 地址。
            </Paragraph>
          </Card>

          <Card title="部署备注" style={{ marginTop: 16 }}>
            <Paragraph style={{ fontSize: 13 }}>
              <Space size={6}>
                <CloudDownloadOutlined />
                <span>
                  Worker 跑的是 Next.js 服务端，因此 <Text code>IRIX_API_BASE_URL</Text>{' '}
                  必须指向 Worker 能访问到的地址（公网域名或隧道地址）。
                </span>
              </Space>
            </Paragraph>
            <Paragraph style={{ fontSize: 13, marginBottom: 0 }} type="secondary">
              内网裸 IP 通常无法从 Cloudflare 回源，建议用 FRP / Cloudflare Tunnel 暴露节点后再填地址。
            </Paragraph>
          </Card>
        </Col>
      </Row>
    </>
  );
}

function preStyle(background: string, color: string): React.CSSProperties {
  return {
    margin: '8px 0 0',
    padding: 14,
    borderRadius: 10,
    fontSize: 12,
    lineHeight: 1.7,
    overflowX: 'auto',
    background,
    color,
  };
}

function EndpointList() {
  const groups = groupedEndpoints();
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div>
      <Paragraph type="secondary" style={{ fontSize: 12, marginTop: -4 }}>
        共登记 <Text strong>{total}</Text> 个端点，{groups.length} 个分组。路径参数以 {'{'}name{'}'} 形式登记。
      </Paragraph>
      <Collapse
        size="small"
        items={groups.map((group) => ({
          key: group.group,
          label: `${group.group}（${group.items.length}）`,
          children: (
            <Flex vertical gap={6}>
              {group.items.map(([key, def]) => (
                <Flex key={key} gap={8} align="center" style={{ minWidth: 0 }}>
                  <Tag
                    color={
                      def.method === 'POST'
                        ? 'orange'
                        : def.method === 'DELETE'
                          ? 'red'
                          : def.method === 'PUT'
                            ? 'purple'
                            : 'blue'
                    }
                    style={{ marginInlineEnd: 0, width: 62, textAlign: 'center' }}
                  >
                    {def.method}
                  </Tag>
                  <Text
                    style={{
                      fontFamily: 'monospace',
                      fontSize: 12,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={def.path}
                  >
                    {def.path}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {key}
                  </Text>
                </Flex>
              ))}
            </Flex>
          ),
        }))}
      />
    </div>
  );
}
