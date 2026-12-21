import { NextResponse } from 'next/server';
import { irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { clearSession } from '@/lib/irix/session';

export const dynamic = 'force-dynamic';

export async function POST() {
  const config = getIrixConfig();

  // 尽力通知后端吊销会话，失败也继续清理本地 Cookie
  if (config.isConfigured) {
    try {
      await irixRequest('logout', { method: 'POST', timeoutMs: 3000 });
    } catch {
      /* 忽略 */
    }
  }

  await clearSession();
  return NextResponse.json({ status: 200, data: true, time: Date.now() });
}
