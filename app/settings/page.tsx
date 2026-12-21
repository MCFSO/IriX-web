import SettingsView from '@/components/SettingsView';
import { fetchAccount, probeMode } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { hasSession, requireSession } from '@/lib/irix/session';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const config = getIrixConfig();

  if (!config.isConfigured) {
    return (
      <SettingsView
        configured={false}
        apiBaseUrl=""
        timeoutMs={config.timeoutMs}
        secureCookie={config.secureCookie}
        wsEnabled={config.wsEnabled}
        wsBaseUrl={config.wsBaseUrl}
        sources={{ apiBaseUrl: config.sources.apiBaseUrl, timeoutMs: config.sources.timeoutMs }}
        probe={{
          ok: false,
          latencyMs: 0,
          error: '尚未配置后端地址：请编辑 irix.config.ts 或设置 IRIX_API_BASE_URL',
        }}
        account={null}
        hasSession={false}
      />
    );
  }

  await requireSession('/settings');

  const [probe, account, session] = await Promise.all([
    probeMode(),
    fetchAccount(),
    hasSession(),
  ]);

  return (
    <SettingsView
      configured
      apiBaseUrl={config.apiBaseUrl}
      timeoutMs={config.timeoutMs}
      secureCookie={config.secureCookie}
      wsEnabled={config.wsEnabled}
      wsBaseUrl={config.wsBaseUrl}
      sources={{ apiBaseUrl: config.sources.apiBaseUrl, timeoutMs: config.sources.timeoutMs }}
      probe={probe}
      account={account}
      hasSession={session}
    />
  );
}
