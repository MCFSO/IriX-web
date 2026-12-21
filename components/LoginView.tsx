'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, App, Button, Card, Flex, Form, Input, Typography, theme } from 'antd';
import { ApiOutlined, LockOutlined, LoginOutlined, UserOutlined } from '@ant-design/icons';
import ConnectionNotice from '@/components/ConnectionNotice';
import { maskBaseUrl } from '@/lib/format';

const { Title, Text, Paragraph } = Typography;

type LoginFormValues = { username: string; password: string };

type LoginViewProps = {
  configured: boolean;
  baseUrl: string;
  /** 登录后跳回的站内路径 */
  next: string;
};

export default function LoginView({ configured, baseUrl, next }: LoginViewProps) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const onFinish = async (values: LoginFormValues) => {
    setLoading(true);
    setError(undefined);
    try {
      const response = await fetch('/api/session/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const payload = (await response.json().catch(() => null)) as
        | { status?: number; data?: unknown }
        | null;

      if (!response.ok || payload?.status !== 200) {
        setError(typeof payload?.data === 'string' ? payload.data : `登录失败（HTTP ${response.status}）`);
        return;
      }

      message.success('登录成功');
      router.push(next || '/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  if (!configured) {
    return (
      <div style={{ maxWidth: 760, margin: '0 auto', paddingTop: 24 }}>
        <ConnectionNotice configured={false} />
      </div>
    );
  }

  return (
    <Flex align="center" justify="center" style={{ minHeight: '100vh', padding: 24 }}>
      <Card
        style={{ width: '100%', maxWidth: 420, borderRadius: 16 }}
        styles={{ body: { padding: 28 } }}
      >
        <Flex align="center" gap={10} style={{ marginBottom: 6 }}>
          <span className="brand-mark">IX</span>
          <Title level={4} style={{ margin: 0, letterSpacing: '-0.02em' }}>
            IriX Console
          </Title>
        </Flex>
        <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 18 }}>
          登录 <Text code>{maskBaseUrl(baseUrl)}</Text> 上的 IriX-Node 账户后才能使用控制台。
        </Paragraph>

        {error && (
          <Alert type="error" showIcon message="登录失败" description={error} style={{ marginBottom: 16 }} />
        )}

        <Form<LoginFormValues> layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
          <Form.Item
            name="username"
            label="用户名"
            rules={[{ required: true, message: '请输入用户名' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="admin" autoComplete="username" allowClear />
          </Form.Item>
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password prefix={<LockOutlined />} placeholder="••••••" autoComplete="current-password" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              htmlType="submit"
              block
              icon={<LoginOutlined />}
              loading={loading}
            >
              登录
            </Button>
          </Form.Item>
        </Form>

        <Paragraph
          type="secondary"
          style={{ fontSize: 12, marginBottom: 0, color: token.colorTextTertiary }}
        >
          <ApiOutlined /> 登录令牌存放在 httpOnly Cookie，浏览器脚本无法读取，页面刷新后仍然有效。
        </Paragraph>
      </Card>
    </Flex>
  );
}
