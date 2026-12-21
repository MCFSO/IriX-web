import { redirect } from 'next/navigation';
import LoginView from '@/components/LoginView';
import { getIrixConfig } from '@/lib/irix/config';
import { hasSession, safeNextPath } from '@/lib/irix/session';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default async function LoginPage({ searchParams }: PageProps) {
  const config = getIrixConfig();
  const { next } = await searchParams;

  // 已登录直接回到目标页，避免重复登录
  if (config.isConfigured && (await hasSession())) {
    redirect(safeNextPath(next));
  }

  return (
    <LoginView
      configured={config.isConfigured}
      baseUrl={config.apiBaseUrl}
      next={safeNextPath(next)}
    />
  );
}
