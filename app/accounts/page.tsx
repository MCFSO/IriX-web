import AccountsView from '@/components/AccountsView';
import ConnectionNotice from '@/components/ConnectionNotice';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { requireSession } from '@/lib/irix/session';
import type { IrixAccount, IrixAccountSummary, IrixPermGroup } from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

export default async function AccountsPage() {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return <ConnectionNotice configured={false} />;
  }

  await requireSession('/accounts');

  const [accountsResult, catalogResult, meResult] = await Promise.allSettled([
    irixRequest<IrixAccountSummary[]>('accountsList'),
    irixRequest<IrixPermGroup[]>('accountCatalog'),
    irixRequest<IrixAccount>('accountMe'),
  ]);

  const me = meResult.status === 'fulfilled' ? meResult.value : null;

  return (
    <AccountsView
      accounts={accountsResult.status === 'fulfilled' ? (accountsResult.value ?? []) : []}
      catalog={catalogResult.status === 'fulfilled' ? (catalogResult.value ?? []) : []}
      self={me?.username}
      isAdmin={Boolean(me?.isAdmin)}
      error={
        accountsResult.status === 'rejected' ? errorMessage(accountsResult.reason) : undefined
      }
    />
  );
}
