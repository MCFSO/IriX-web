import { NextResponse } from 'next/server';
import { errorMessage, irixRequest } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { persistSession } from '@/lib/irix/session';
import type { IrixLoginResult } from '@/lib/irix/types';

export const dynamic = 'force-dynamic';

function fail(message: string, status: number) {
  return NextResponse.json({ status, data: message, time: Date.now() }, { status });
}

export async function POST(request: Request) {
  const config = getIrixConfig();
  if (!config.isConfigured) {
    return fail('尚未配置 IriX-Node 后端地址，请先编辑 irix.config.ts 或设置 IRIX_API_BASE_URL', 428);
  }

  let payload: { username?: string; password?: string };
  try {
    payload = (await request.json()) as { username?: string; password?: string };
  } catch {
    return fail('请求体不是合法 JSON', 400);
  }

  const username = payload.username?.trim();
  const password = payload.password;
  if (!username || !password) {
    return fail('用户名与密码不能为空', 400);
  }

  try {
    const result = await irixRequest<IrixLoginResult>('login', {
      method: 'POST',
      token: null,
      body: { username, password },
    });

    const expiresAt = Number(result.expiresAt);
    const now = Date.now();
    const maxAge = Number.isFinite(expiresAt)
      ? Math.min(
          7 * 24 * 3600,
          Math.max(300, Math.floor(((expiresAt > 1e12 ? expiresAt : expiresAt * 1000) - now) / 1000)),
        )
      : 12 * 3600;

    await persistSession(result.token, maxAge, config.secureCookie);

    return NextResponse.json({
      status: 200,
      data: {
        username: result.username,
        isAdmin: result.isAdmin,
        mustChangePassword: result.mustChangePassword,
      },
      time: now,
    });
  } catch (error) {
    return fail(errorMessage(error), 401);
  }
}
