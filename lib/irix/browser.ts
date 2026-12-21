'use client';

import { beginIrixActionAudit, finishIrixActionAudit } from './action-log';

type IrixEnvelopeLike = { status?: number; data?: unknown };

type CallOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  query?: Record<string, string | number | undefined | null>;
  body?: unknown;
  /** multipart 上传：直接透传 FormData */
  formData?: FormData;
};

/**
 * 浏览器侧统一走 BFF（/api/irix/*），携带 httpOnly Cookie 会话，无需 CORS。
 */
export async function callIrix<T>(path: string, options: CallOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  // 前端动作审计：业务请求发出前采集上下文，成功/失败都在返回前入队。
  // capture 为 null 表示这次调用不是业务动作（轮询 GET 等），或当前在服务端渲染。
  const capture = beginIrixActionAudit(method, path, options.query, options.body);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const url = new URL(`/api/irix${path}`, window.location.origin);
  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      cache: 'no-store',
    });
  } catch (error) {
    finishIrixActionAudit(
      capture,
      startedAt,
      false,
      error instanceof Error ? error.message : String(error),
    );
    throw error;
  }

  const payload = (await response.json().catch(() => null)) as IrixEnvelopeLike | null;
  if (!response.ok || (payload && typeof payload.status === 'number' && payload.status !== 200)) {
    const message =
      typeof payload?.data === 'string' ? payload.data : `请求失败（HTTP ${response.status}）`;
    finishIrixActionAudit(capture, startedAt, false, message);
    throw new Error(message);
  }
  finishIrixActionAudit(capture, startedAt, true);
  return payload?.data as T;
}
