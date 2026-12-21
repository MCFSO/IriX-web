import SystemView from '@/components/SystemView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type {
  IrixDefenseStatus,
  IrixJavaRuntimes,
  IrixLoad,
  IrixMode,
  IrixPairStatus,
  IrixTimeStatus,
} from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function SystemPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/system');

  const errors: string[] = [];
  let mode: IrixMode | null = null;
  try {
    mode = await irixRequest<IrixMode>('mode', { token: null });
  } catch (error) {
    errors.push(`运行模式：${errorMessage(error)}`);
  }

  const [loadResult, timeResult, defenseResult, pairResult, javaResult, auditResult] =
    await Promise.allSettled([
      irixRequest<IrixLoad>('load'),
      irixRequest<IrixTimeStatus>('timeStatus'),
      irixRequest<IrixDefenseStatus>('defenseStatus'),
      irixRequest<IrixPairStatus>('pairStatus'),
      irixRequest<IrixJavaRuntimes>('javaRuntimes'),
      irixRequest<string>('auditLog', { query: { tail: 500 } }),
    ]);

  const pick = <T,>(result: PromiseSettledResult<T>, label: string): T | null => {
    if (result.status === 'fulfilled') return result.value;
    errors.push(`${label}：${errorMessage(result.reason)}`);
    return null;
  };

  return (
    <SystemView
      mode={mode}
      load={pick(loadResult, '负载调谐')}
      time={pick(timeResult, '时间系统')}
      defense={pick(defenseResult, 'DDoS 防御')}
      pair={pick(pairResult, '配对状态')}
      java={pick(javaResult, 'Java 运行时')}
      auditLog={
        auditResult.status === 'fulfilled' && typeof auditResult.value === 'string'
          ? auditResult.value
          : ''
      }
      errors={errors}
    />
  );
}
