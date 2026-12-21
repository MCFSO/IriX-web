import ContainersView from '@/components/ContainersView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type {
  IrixContainer,
  IrixContainerInfo,
  IrixImage,
  IrixNetwork,
  IrixVolume,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function ContainersPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/containers');

  const [infoResult, listResult, imageResult, volumeResult, networkResult] = await Promise.allSettled([
    irixRequest<IrixContainerInfo>('containerInfo'),
    irixRequest<IrixContainer[]>('containerList', { query: { all: '1' } }),
    irixRequest<IrixImage[]>('imageList'),
    irixRequest<IrixVolume[]>('volumeList'),
    irixRequest<IrixNetwork[]>('networkList'),
  ]);

  const errors: string[] = [];
  const unwrapList = <T,>(result: PromiseSettledResult<unknown>, label: string): T[] => {
    if (result.status === 'fulfilled') {
      const value = result.value;
      if (Array.isArray(value)) return value as T[];
      const items = (value as { items?: unknown })?.items;
      return Array.isArray(items) ? (items as T[]) : [];
    }
    errors.push(`${label}：${errorMessage(result.reason)}`);
    return [];
  };

  return (
    <ContainersView
      info={infoResult.status === 'fulfilled' ? infoResult.value : null}
      infoError={infoResult.status === 'rejected' ? errorMessage(infoResult.reason) : undefined}
      containers={unwrapList<IrixContainer>(listResult, '容器列表')}
      containersError={listResult.status === 'rejected' ? errorMessage(listResult.reason) : undefined}
      images={unwrapList<IrixImage>(imageResult, '镜像列表')}
      volumes={unwrapList<IrixVolume>(volumeResult, '数据卷')}
      networks={unwrapList<IrixNetwork>(networkResult, '网络')}
    />
  );
}
