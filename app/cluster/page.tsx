import ClusterView from '@/components/ClusterView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type {
  IrixBackendDaemon,
  IrixBackendOverview,
  IrixClusterStatus,
  IrixMode,
  IrixPeer,
  IrixSyncEntry,
  IrixVaultStatus,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function ClusterPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/cluster');

  let mode: IrixMode | null = null;
  try {
    mode = await irixRequest<IrixMode>('mode', { token: null });
  } catch {
    mode = null;
  }
  const backendMode = mode?.mode === 'backend';
  const errors: string[] = [];

  // 管理后端（backend）：backendOverview / backendDaemons 由后端自带；
  // 其余节点域接口（clusterStatus/clusterPeers/clusterFiles/vaultStatus）经后端代理（无 daemonId → 自动分配节点）透传。
  const [clusterResult, peersResult, filesResult, backendResult, daemonsResult, vaultResult] =
    await Promise.allSettled([
      irixRequest<IrixClusterStatus>('clusterStatus'),
      irixRequest<IrixPeer[]>('clusterPeers'),
      irixRequest<{ items?: IrixSyncEntry[]; absolutePath?: string }>('clusterFiles', {
        query: { page: 1, page_size: 100 },
      }),
      irixRequest<IrixBackendOverview>('backendOverview'),
      irixRequest<{ items?: IrixBackendDaemon[] }>('backendDaemons'),
      irixRequest<IrixVaultStatus>('vaultStatus'),
    ]);

  const pick = <T,>(result: PromiseSettledResult<T>, label: string): T | null => {
    if (result.status === 'fulfilled') return result.value;
    errors.push(`${label}：${errorMessage(result.reason)}`);
    return null;
  };
  const listOf = <T,>(result: PromiseSettledResult<{ items?: T[] } | T[]>, label: string): T[] => {
    if (result.status === 'rejected') {
      errors.push(`${label}：${errorMessage(result.reason)}`);
      return [];
    }
    return Array.isArray(result.value) ? result.value : (result.value?.items ?? []);
  };

  const filesValue =
    filesResult.status === 'fulfilled'
      ? filesResult.value
      : null;

  return (
    <ClusterView
      cluster={pick(clusterResult, '集群状态')}
      peers={listOf<IrixPeer>(peersResult, '对等节点')}
      files={filesValue?.items ?? []}
      filesPath={filesValue?.absolutePath}
      backend={pick(backendResult, '管理后端概览')}
      daemons={listOf<IrixBackendDaemon>(daemonsResult, 'Daemon 列表')}
      vault={pick(vaultResult, '保险库状态')}
      errors={errors}
      backendMode={backendMode}
    />
  );
}
