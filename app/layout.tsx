import type { Metadata, Viewport } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import AppShell from '@/components/AppShell';
import Providers from './providers';
import { fetchAccount, probeMode } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'IriX Console',
  description: '基于 Next.js 与 Ant Design 的 IriX-Node 控制台，可部署到 Cloudflare Workers',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const config = getIrixConfig();

  let account = null;
  let reachable: boolean | undefined;

  if (config.isConfigured) {
    account = await fetchAccount();
    const probe = await probeMode();
    reachable = account ? true : probe.ok;
  }

  return (
    <html lang="zh-CN" data-theme="light" suppressHydrationWarning>
      <body>
        <AntdRegistry>
          <Providers>
            <AppShell
              account={
                account
                  ? { username: account.username, isAdmin: account.isAdmin }
                  : null
              }
              connection={{
                configured: config.isConfigured,
                baseUrl: config.apiBaseUrl,
                reachable,
              }}
            >
              {children}
            </AppShell>
          </Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
