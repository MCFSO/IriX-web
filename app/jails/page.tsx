import JailsView from '@/components/JailsView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type { IrixBastilleRelease, IrixForward, IrixJail } from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function JailsPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/jails');

  const [releaseResult, jailResult, forwardResult] = await Promise.allSettled([
    irixRequest<IrixBastilleRelease[]>('bastilleReleases'),
    irixRequest<IrixJail[]>('bastilleList'),
    irixRequest<IrixForward[]>('bastilleForwards'),
  ]);

  const errors: string[] = [];
  const listOf = <T,>(result: PromiseSettledResult<unknown>, label: string): T[] => {
    if (result.status === 'rejected') {
      errors.push(`${label}：${errorMessage(result.reason)}`);
      return [];
    }
    if (Array.isArray(result.value)) return result.value as T[];
    const items = (result.value as { items?: unknown })?.items;
    return Array.isArray(items) ? (items as T[]) : [];
  };

  return (
    <JailsView
      releases={listOf<IrixBastilleRelease>(releaseResult, 'Bastille 发行版')}
      jails={listOf<IrixJail>(jailResult, 'jail 列表')}
      forwards={listOf<IrixForward>(forwardResult, '端口转发')}
      errors={errors}
    />
  );
}
