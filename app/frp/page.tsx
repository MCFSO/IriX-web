import FrpView from '@/components/FrpView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type { IrixFrpStatus } from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function FrpPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/frp');

  let status: IrixFrpStatus | null = null;
  let error: string | undefined;

  try {
    status = await irixRequest<IrixFrpStatus>('frpStatus');
  } catch (err) {
    error = errorMessage(err);
  }

  return <FrpView status={status} error={error} />;
}
