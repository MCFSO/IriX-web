import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const SESSION_COOKIE = 'irix_session';

/** 读取登录会话令牌（httpOnly Cookie，仅在服务端可用） */
export async function readSessionToken(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(SESSION_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

/** 只能在 Route Handler / Server Action 中调用 */
export async function persistSession(
  token: string,
  maxAgeSeconds: number,
  secure: boolean,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    maxAge: Math.max(60, Math.floor(maxAgeSeconds)),
  });
}

/** 只能在 Route Handler / Server Action 中调用 */
export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await readSessionToken());
}

/**
 * 页面级登录闸门：没有会话直接跳登录页（只读 Cookie，不请求后端）。
 * next 用于登录后跳回原页面。
 */
export async function requireSession(next: string = '/'): Promise<void> {
  if (await hasSession()) return;
  const target = safeNextPath(next);
  redirect(target === '/' ? '/login' : `/login?next=${encodeURIComponent(target)}`);
}

/** 登录成功后允许跳回的站内路径，防止开放重定向 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return '/';
  if (!next.startsWith('/') || next.startsWith('//')) return '/';
  return next;
}
