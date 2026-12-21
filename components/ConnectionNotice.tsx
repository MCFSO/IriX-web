'use client';

import Link from 'next/link';
import { Alert, Button, Card, Flex, Space, Typography, theme } from 'antd';
import { ApiOutlined, ReloadOutlined } from '@ant-design/icons';

const { Paragraph, Text } = Typography;

const CONFIG_SNIPPET = `// irix.config.ts
const config: IrixConfig = {
  apiBaseUrl: 'https://irix.example.com', // 你的 IriX-Node 地址
  timeoutMs: 10000,
};`;

const ENV_SNIPPET = `# .env.local（本地）或 wrangler secret put（Cloudflare Workers）
IRIX_API_BASE_URL=https://irix.example.com`;

type Props = {
  title?: string;
  message?: string;
  configured: boolean;
  baseUrl?: string;
};

export default function ConnectionNotice({
  title,
  message,
  configured,
  baseUrl,
}: Props) {
  const { token } = theme.useToken();

  return (
    <Card>
      <Alert
        type={configured ? 'error' : 'warning'}
        showIcon
        icon={<ApiOutlined />}
        message={title ?? (configured ? '无法连接到 IriX-Node' : '尚未配置后端')}
        description={message}
        style={{ marginBottom: 18 }}
      />

      <Flex gap={16} wrap align="flex-start">
        <div style={{ flex: '1 1 380px', minWidth: 320 }}>
          <Text strong>方式一：改配置文件（推荐给自建部署）</Text>
          <Paragraph type="secondary" style={{ fontSize: 13, margin: '4px 0 8px' }}>
            编辑仓库根目录的 <Text code>irix.config.ts</Text>，保存后刷新页面即可。
          </Paragraph>
          <pre
            style={{
              margin: 0,
              padding: 14,
              borderRadius: 10,
              fontSize: 12,
              lineHeight: 1.7,
              overflowX: 'auto',
              background: token.colorFillQuaternary,
              color: token.colorTextSecondary,
            }}
          >
            {CONFIG_SNIPPET}
          </pre>
        </div>

        <div style={{ flex: '1 1 380px', minWidth: 320 }}>
          <Text strong>方式二：环境变量（推荐给 Workers / 容器）</Text>
          <Paragraph type="secondary" style={{ fontSize: 13, margin: '4px 0 8px' }}>
            环境变量优先级高于配置文件，改完重新部署即可，无需改代码。
          </Paragraph>
          <pre
            style={{
              margin: 0,
              padding: 14,
              borderRadius: 10,
              fontSize: 12,
              lineHeight: 1.7,
              overflowX: 'auto',
              background: token.colorFillQuaternary,
              color: token.colorTextSecondary,
            }}
          >
            {ENV_SNIPPET}
          </pre>
        </div>
      </Flex>

      {baseUrl && (
        <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 14, marginBottom: 0 }}>
          当前配置的地址：<Text code>{baseUrl}</Text>
        </Paragraph>
      )}

      <Paragraph type="secondary" style={{ fontSize: 12, marginTop: 12, marginBottom: 0 }}>
        配置好地址后，用 IriX-Node 的账号密码登录即可，没有其他必填项。
      </Paragraph>

      <Space style={{ marginTop: 16 }}>
        <Link href="/settings">
          <Button type="primary" icon={<ApiOutlined />}>
            查看连接设置
          </Button>
        </Link>
        <Button icon={<ReloadOutlined />} onClick={() => window.location.reload()}>
          重新加载
        </Button>
      </Space>
    </Card>
  );
}
