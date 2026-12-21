import BackendOverviewView from '@/components/BackendOverviewView';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type {
  IrixBackendDaemon,
  IrixBackendDaemonTrend,
  IrixBackendInstances,
  IrixBackendOverview,
  IrixHostMetrics,
  IrixMode,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const config = getIrixConfig();

  if (!config.isConfigured) {
    return (
      <div style={{ maxWidth: 720, margin: '48px auto', padding: 24 }}>
        <h2>尚未配置管理后端地址</h2>
        <p>
          请编辑 irix.config.ts 的 apiBaseUrl，或设置环境变量 IRIX_API_BASE_URL，指向以{' '}
          <code>-mode backend</code> 启动的管理后端。Web 控制台只连管理后端，节点由管理后端连接。
        </p>
      </div>
    );
  }

  await requireSession('/');

  const errors: string[] = [];
  let mode: IrixMode | null = null;
  try {
    mode = await irixRequest<IrixMode>('mode', { token: null });
  } catch (error) {
    errors.push(`运行模式：${errorMessage(error)}`);
  }

  // Web 控制台只连管理后端：不再支持直连节点的 Daemon 模式。
  if (mode?.mode !== 'backend') {
    return (
      <div style={{ maxWidth: 760, margin: '48px auto', padding: 24 }}>
        <h2>Web 控制台只支持连接管理后端（-mode backend）</h2>
        <p>
          当前连接的服务不是管理后端（mode = {mode?.mode ?? '未知'}）。请用{' '}
          <code>-mode backend</code> 启动管理后端，并把 IRIX_API_BASE_URL 指向它；节点由管理后端连接。
        </p>
      </div>
    );
  }

  const [overviewResult, daemonsResult, instancesResult] = await Promise.allSettled([
    irixRequest<IrixBackendOverview>('backendOverview'),
    irixRequest<{ items?: IrixBackendDaemon[] }>('backendDaemons'),
    irixRequest<IrixBackendInstances>('backendInstances'),
  ]);

  const pick = <T,>(result: PromiseSettledResult<T>, label: string): T | null => {
    if (result.status === 'fulfilled') return result.value;
    errors.push(`${label}：${errorMessage(result.reason)}`);
    return null;
  };

  const overview = pick(overviewResult, '后端概览');
  const daemons = daemonsResult.status === 'fulfilled' ? (daemonsResult.value?.items ?? []) : [];
  if (daemonsResult.status === 'rejected') {
    errors.push(`Daemon 列表：${errorMessage(daemonsResult.reason)}`);
  }
  const instances =
    instancesResult.status === 'fulfilled' ? (instancesResult.value?.items ?? []) : [];
  if (instancesResult.status === 'rejected') {
    errors.push(`实例列表：${errorMessage(instancesResult.reason)}`);
  }

  const initialDaemonId = daemons.find((d) => d.online)?.id ?? daemons[0]?.id;
  let initialTrend: IrixHostMetrics | null = null;
  if (initialDaemonId) {
    try {
      const trend = await irixRequest<IrixBackendDaemonTrend>('backendDaemonTrend', {
        params: { id: initialDaemonId },
        query: { minutes: 1440 },
      });
      initialTrend = trend?.trend ?? null;
    } catch (error) {
      errors.push(`节点资源趋势：${errorMessage(error)}`);
    }
  }

  return (
    <BackendOverviewView
      baseUrl={config.apiBaseUrl}
      overview={overview}
      daemons={daemons}
      instances={instances}
      initialDaemonId={initialDaemonId}
      initialTrend={initialTrend}
      errors={errors}
    />
  );
}
