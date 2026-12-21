'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  App,
  Avatar,
  Breadcrumb,
  Button,
  Dropdown,
  Layout,
  Menu,
  Space,
  Tag,
  Tooltip,
  theme,
} from 'antd';
import type { MenuProps } from 'antd';
import {
  ApiOutlined,
  AppstoreOutlined,
  BulbFilled,
  BulbOutlined,
  CloudServerOutlined,
  ContainerOutlined,
  DashboardOutlined,
  LinkOutlined,
  LoginOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PartitionOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useThemeMode } from '@/app/providers';
import { maskBaseUrl } from '@/lib/format';
import { flushIrixActionAudit } from '@/lib/irix/action-log';

const { Header, Sider, Content, Footer } = Layout;

const NAV = [
  { key: '/', icon: <DashboardOutlined />, label: '概览' },
  { key: '/instances', icon: <CloudServerOutlined />, label: '实例' },
  { key: '/containers', icon: <ContainerOutlined />, label: '容器' },
  { key: '/jails', icon: <AppstoreOutlined />, label: 'Jail' },
  { key: '/frp', icon: <ApiOutlined />, label: '隧道' },
  { key: '/cluster', icon: <PartitionOutlined />, label: '集群' },
  { key: '/system', icon: <SettingOutlined />, label: '系统' },
  { key: '/accounts', icon: <TeamOutlined />, label: '账户' },
  { key: '/settings', icon: <LinkOutlined />, label: '连接' },
];

export type AppShellAccount = { username?: string; isAdmin?: boolean } | null;
export type AppShellConnection = {
  configured: boolean;
  baseUrl: string;
  reachable?: boolean;
};

type AppShellProps = {
  account: AppShellAccount;
  connection: AppShellConnection;
  children: React.ReactNode;
};

function resolveSelectedKey(pathname: string): string {
  if (pathname.startsWith('/instances')) return '/instances';
  if (pathname.startsWith('/containers')) return '/containers';
  if (pathname.startsWith('/jails')) return '/jails';
  if (pathname.startsWith('/frp')) return '/frp';
  if (pathname.startsWith('/cluster')) return '/cluster';
  if (pathname.startsWith('/system')) return '/system';
  if (pathname.startsWith('/accounts')) return '/accounts';
  if (pathname.startsWith('/settings')) return '/settings';
  return '/';
}

function resolveBreadcrumb(pathname: string): string[] {
  if (pathname.startsWith('/instances')) return ['实例'];
  if (pathname.startsWith('/containers')) return ['容器'];
  if (pathname.startsWith('/jails')) return ['Jail'];
  if (pathname.startsWith('/frp')) return ['隧道'];
  if (pathname.startsWith('/cluster')) return ['集群'];
  if (pathname.startsWith('/system')) return ['系统'];
  if (pathname.startsWith('/accounts')) return ['账户'];
  if (pathname.startsWith('/settings')) return ['连接'];
  if (pathname.startsWith('/login')) return ['登录'];
  return ['概览'];
}

export default function AppShell({ account, connection, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const { mode, toggle } = useThemeMode();
  const [collapsed, setCollapsed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const isLoginPage = pathname === '/login';

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      // 先把待上报的动作审计发完，再退出登录（否则队列会被归到下一个登录账户名下）。
      await flushIrixActionAudit().catch(() => undefined);
      await fetch('/api/session/logout', { method: 'POST' });
      message.success('已退出登录');
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  if (isLoginPage) {
    return <>{children}</>;
  }

  // 容器 / Jail / FRP 等节点级页面统一经管理后端透传（不带 daemonId 时由后端自动分配节点）。
  const menuItems: MenuProps['items'] = NAV.map((item) => ({
    key: item.key,
    icon: item.icon,
    label: <Link href={item.key}>{item.label}</Link>,
  }));

  const accountItems: MenuProps['items'] = account
    ? [
        {
          key: 'account',
          label: account.username ?? '已登录',
          icon: <UserOutlined />,
          disabled: true,
        },
        { type: 'divider' },
        { key: 'settings', icon: <SettingOutlined />, label: '连接设置' },
        { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
      ]
    : [
        { key: 'login', icon: <LoginOutlined />, label: '登录 IriX-Node' },
        { key: 'settings', icon: <SettingOutlined />, label: '连接设置' },
      ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        theme={mode === 'dark' ? 'dark' : 'light'}
        collapsible
        collapsed={collapsed}
        onBreakpoint={(broken) => setCollapsed(broken)}
        breakpoint="lg"
        trigger={null}
        width={228}
        collapsedWidth={72}
        style={{
          borderRight: `1px solid ${token.colorBorderSecondary}`,
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflow: 'auto',
        }}
      >
        <Link href="/">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              height: 62,
              padding: collapsed ? '0 19px' : '0 20px',
              overflow: 'hidden',
            }}
          >
            <span className="brand-mark">IX</span>
            {!collapsed && (
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 650,
                  letterSpacing: '-0.01em',
                  whiteSpace: 'nowrap',
                }}
              >
                IriX Console
              </span>
            )}
          </div>
        </Link>

        <Menu
          mode="inline"
          selectedKeys={[resolveSelectedKey(pathname)]}
          items={menuItems}
          style={{ borderInlineEnd: 'none', padding: '4px 8px' }}
        />

        {!collapsed && (
          <div style={{ padding: '12px 16px 20px' }}>
            <div
              style={{
                borderRadius: 12,
                padding: 14,
                background:
                  mode === 'dark'
                    ? 'linear-gradient(160deg, rgba(99,102,241,0.22), rgba(124,58,237,0.08))'
                    : 'linear-gradient(160deg, rgba(79,70,229,0.10), rgba(124,58,237,0.04))',
                border: `1px solid ${token.colorBorderSecondary}`,
              }}
            >
              <div style={{ fontSize: 12, color: token.colorTextSecondary }}>后端节点</div>
              <div style={{ fontWeight: 600, marginTop: 2, wordBreak: 'break-all' }}>
                {connection.configured ? maskBaseUrl(connection.baseUrl) : '未配置'}
              </div>
              <div style={{ fontSize: 12, color: token.colorTextTertiary, marginTop: 4 }}>
                {account ? `已登录 · ${account.username ?? '账户'}` : '未登录'}
              </div>
              {account ? (
                <Link href="/settings">
                  <Button size="small" type="primary" block style={{ marginTop: 10 }}>
                    查看连接
                  </Button>
                </Link>
              ) : (
                <Button
                  size="small"
                  type="primary"
                  block
                  style={{ marginTop: 10 }}
                  loading={signingOut}
                  onClick={async () => {
                    // Cookie 失效或不属于当前后端时，/login 会因 Cookie 存在而跳回首页。
                    // 先清掉旧会话再进登录页，避免「登录账号」点不动。
                    setSigningOut(true);
                    try {
                      await fetch('/api/session/logout', { method: 'POST' });
                    } catch {
                      /* 忽略清理失败 */
                    }
                    setSigningOut(false);
                    router.push('/login');
                    router.refresh();
                  }}
                >
                  登录账号
                </Button>
              )}
            </div>
          </div>
        )}
      </Sider>

      <Layout>
        <Header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            height: 62,
            lineHeight: 'normal',
            padding: '0 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            background: mode === 'dark' ? 'rgba(11,11,15,0.82)' : 'rgba(255,255,255,0.82)',
            backdropFilter: 'saturate(180%) blur(12px)',
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Space size={12} align="center">
            <Button
              type="text"
              aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed((prev) => !prev)}
            />
            <Breadcrumb
              items={[
                { title: <Link href="/">IriX</Link> },
                ...resolveBreadcrumb(pathname).map((title) => ({ title })),
              ]}
            />
          </Space>

          <Space size={8} align="center">
            <Tooltip
              title={connection.configured ? connection.baseUrl : '尚未配置后端地址'}
            >
              <Tag
                color={connection.configured ? (connection.reachable === false ? 'error' : 'processing') : 'default'}
                style={{ marginInlineEnd: 0 }}
              >
                {connection.configured
                  ? connection.reachable === false
                    ? '连接异常'
                    : '已配置'
                  : '未配置'}
              </Tag>
            </Tooltip>

            <Tooltip title={mode === 'dark' ? '切换浅色' : '切换深色'}>
              <Button
                type="text"
                aria-label="切换主题"
                icon={mode === 'dark' ? <BulbFilled /> : <BulbOutlined />}
                onClick={toggle}
              />
            </Tooltip>

            {account ? (
              <Dropdown
                menu={{
                  items: accountItems,
                  onClick: ({ key }) => {
                    if (key === 'logout') void handleSignOut();
                    if (key === 'settings') router.push('/settings');
                  },
                }}
                placement="bottomRight"
                trigger={['click']}
              >
                <Space size={8} style={{ cursor: 'pointer', paddingLeft: 4 }}>
                  <Avatar
                    size={30}
                    style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', flex: 'none' }}
                  >
                    {(account.username ?? 'I').slice(0, 1).toUpperCase()}
                  </Avatar>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{account.username ?? '账户'}</span>
                </Space>
              </Dropdown>
            ) : (
              <Link href="/login">
                <Button type="primary" size="small" icon={<LoginOutlined />} loading={signingOut}>
                  登录
                </Button>
              </Link>
            )}
          </Space>
        </Header>

        <Content style={{ padding: '20px 20px 8px' }}>
          <div style={{ maxWidth: 1360, margin: '0 auto' }}>{children}</div>
        </Content>

        <Footer
          style={{
            textAlign: 'center',
            fontSize: 12,
            color: token.colorTextTertiary,
            padding: '12px 20px 18px',
          }}
        >
          <Space size={6} split={<span>·</span>}>
            <span>IriX Console</span>
            <span>Next.js 16 + Ant Design 6</span>
            <span>
              <ApiOutlined /> {connection.configured ? maskBaseUrl(connection.baseUrl) : '未连接后端'}
            </span>
          </Space>
        </Footer>
      </Layout>
    </Layout>
  );
}
