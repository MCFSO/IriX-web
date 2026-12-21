import InstancesView from '@/components/InstancesView';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type {
  IrixBackendDaemon,
  IrixBackendInstances,
  IrixInstanceDetail,
  IrixInstancePage,
  IrixMode,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<{
  keyword?: string;
  page?: string;
}>;

export default async function InstancesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const config = getIrixConfig();
  const { keyword = '', page } = await searchParams;

  if (!config.isConfigured) {
    return <InstancesView configured={false} keyword={keyword} data={null} />;
  }

  await requireSession('/instances');

  const currentPage = Math.max(1, Number(page) || 1);
  const pageSize = 20;

  let data: IrixInstancePage | null = null;
  let error: string | undefined;
  let mode: IrixMode | null = null;
  let daemons: IrixBackendDaemon[] = [];

  try {
    mode = await irixRequest<IrixMode>('mode', { token: null });
  } catch {
    mode = null;
  }

  // Web 只连管理后端：实例列表来自后端聚合（各 Daemon 的实例，带 daemonId/daemonName）。
  try {
    const [instResult, daemonResult] = await Promise.allSettled([
      irixRequest<IrixBackendInstances>('backendInstances'),
      irixRequest<{ items?: IrixBackendDaemon[] }>('backendDaemons'),
    ]);
    if (daemonResult.status === 'fulfilled') {
      daemons = daemonResult.value?.items ?? [];
    }
    if (instResult.status === 'rejected') {
      throw instResult.reason;
    }
    const all = instResult.value?.items ?? [];
    const kw = keyword.trim().toLowerCase();
    const filtered = kw
      ? all.filter((item) => {
          const nickname = item.config?.nickname ?? '';
          return (
            nickname.toLowerCase().includes(kw) ||
            item.instanceUuid.toLowerCase().includes(kw) ||
            String(item.daemonName ?? '').toLowerCase().includes(kw)
          );
        })
      : all;
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    const pageNo = Math.min(Math.max(1, currentPage), maxPage);
    data = {
      maxPage,
      pageSize,
      page: pageNo,
      total,
      data: filtered.slice((pageNo - 1) * pageSize, pageNo * pageSize) as IrixInstanceDetail[],
    };
    const partialErrors = instResult.value?.errors ?? [];
    if (partialErrors.length > 0) {
      error = partialErrors
        .map((item) => `${item.daemonName ?? item.daemonId ?? '节点'}：${item.error ?? '获取失败'}`)
        .join('；');
    }
  } catch (err) {
    error = errorMessage(err);
  }

  return (
    <InstancesView
      configured
      keyword={keyword}
      data={data}
      error={error}
      mode={mode}
      daemons={daemons}
    />
  );
}
