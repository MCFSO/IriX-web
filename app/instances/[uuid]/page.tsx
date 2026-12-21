import InstanceDetailView from '@/components/InstanceDetailView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { detectModeKind, errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import { normalizeLogText } from '@/lib/format';
import type {
  IrixBackendInstances,
  IrixBackupItem,
  IrixFileList,
  IrixInstanceDetail,
  IrixInstanceStats,
  IrixMetricSample,
  IrixPluginItem,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ uuid: string }>;
  searchParams: Promise<{ daemonId?: string }>;
};

export default async function InstanceDetailPage({ params, searchParams }: PageProps) {
  const config = getIrixConfig();
  const { uuid } = await params;

  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession(`/instances/${uuid}`);

  let { daemonId } = await searchParams;
  // 管理后端（backend）模式下：实例详情/文件等请求需要 daemonId 才能经后端代理到对应节点。
  // 从实例列表点进来的链接已带 daemonId；直接打开 URL 时这里补一次聚合查询。
  if (!daemonId) {
    try {
      if ((await detectModeKind()) === 'backend') {
        const agg = await irixRequest<IrixBackendInstances>('backendInstances');
        const hit = agg.items?.find((item) => item.instanceUuid === uuid);
        daemonId = hit?.daemonId;
      }
    } catch {
      /* 查不到就让后续请求按原样发出并报错 */
    }
  }
  const sideErrors: string[] = [];

  const [detailResult, logResult, historyResult, statsResult, metricsResult, pluginsResult, backupsResult, filesResult] =
    await Promise.allSettled([
      irixRequest<IrixInstanceDetail>('instanceDetail', { query: { uuid, daemonId } }),
      irixRequest<string>('instanceOutputLog', { query: { uuid, daemonId, size: 64 } }),
      irixRequest<string>('instanceLogs', { query: { uuid, daemonId, tail: 500 } }),
      irixRequest<IrixInstanceStats>('instanceStats', { query: { uuid, daemonId } }),
      irixRequest<{ samples?: IrixMetricSample[] }>('instanceMetrics', {
        query: { uuid, daemonId, minutes: 15 },
      }),
      irixRequest<{ items?: IrixPluginItem[] }>('instancePlugins', { query: { uuid, daemonId } }),
      irixRequest<{ items?: IrixBackupItem[] }>('instanceBackups', { query: { uuid, daemonId } }),
      irixRequest<IrixFileList>('filesList', { query: { uuid, daemonId, target: '/', page: 1, page_size: 100 } }),
    ]);

  const collect = (label: string, result: PromiseSettledResult<unknown>) => {
    if (result.status === 'rejected') sideErrors.push(`${label}：${errorMessage(result.reason)}`);
  };

  collect('历史日志', historyResult);
  collect('实时指标', statsResult);
  collect('监控历史', metricsResult);
  collect('插件元数据', pluginsResult);
  collect('备份列表', backupsResult);
  collect('文件列表', filesResult);

  return (
    <InstanceDetailView
      uuid={uuid}
      daemonId={daemonId}
      detail={detailResult.status === 'fulfilled' ? detailResult.value : null}
      error={detailResult.status === 'rejected' ? errorMessage(detailResult.reason) : undefined}
      log={
        logResult.status === 'fulfilled' && typeof logResult.value === 'string'
          ? normalizeLogText(logResult.value)
          : ''
      }
      historyLog={
        historyResult.status === 'fulfilled' && typeof historyResult.value === 'string'
          ? normalizeLogText(historyResult.value)
          : ''
      }
      stats={statsResult.status === 'fulfilled' ? statsResult.value : null}
      samples={metricsResult.status === 'fulfilled' ? (metricsResult.value.samples ?? []) : []}
      plugins={pluginsResult.status === 'fulfilled' ? (pluginsResult.value.items ?? []) : []}
      backups={backupsResult.status === 'fulfilled' ? (backupsResult.value.items ?? []) : []}
      files={filesResult.status === 'fulfilled' ? filesResult.value : null}
      filesError={filesResult.status === 'rejected' ? errorMessage(filesResult.reason) : undefined}
      sideErrors={sideErrors}
    />
  );
}
