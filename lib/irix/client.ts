import { buildPath, endpoints, type EndpointKey, type EndpointMethod } from './endpoints';
import { getIrixConfig } from './config';
import { readSessionToken } from './session';
import type { IrixAccount, IrixMode } from './types';

export class IrixError extends Error {
  readonly status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'IrixError';
    this.status = status;
  }
}

export type IrixRequestOptions = {
  method?: EndpointMethod;
  /** 路径参数，例如 { id: 'abc' } 填充 /api/container/{id}/start */
  params?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | null | undefined>;
  /** JSON 请求体 */
  body?: unknown;
  /** 原样转发请求体（multipart 上传用） */
  rawBody?: { data: BodyInit | null; contentType: string };
  /** 显式指定令牌：null 表示匿名请求（登录接口用），不传则自动读取登录会话 */
  token?: string | null;
  timeoutMs?: number;
};

export type QueryInput = NonNullable<IrixRequestOptions['query']>;

function buildUrl(baseUrl: string, path: string, query?: QueryInput): URL {
  const url = new URL(`${baseUrl}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

function resolveTimeout(explicit?: number): number {
  const config = getIrixConfig();
  return explicit && explicit > 0 ? explicit : config.timeoutMs;
}

export type IrixModeKind = 'daemon' | 'backend';

type ModeCache = { at: number; mode: IrixModeKind | null };
let modeCache: ModeCache = { at: 0, mode: null };

/**
 * 判断被连接的服务是 daemon（节点）还是 backend（管理后端）。
 *
 * 前端约定：Web 控制台**只连管理后端**（backend），节点由后端去连。
 * backend 模式下，所有「节点域」API 都由 irixFetch 自动改写为
 * `/api/backend/proxy/{daemonId}/<原路径>`（见 backendProxyRewrite）。
 * 结果缓存 4 秒，避免每个请求都探测一次。
 */
export async function detectModeKind(force = false): Promise<IrixModeKind | null> {
  const config = getIrixConfig();
  if (!config.apiBaseUrl) return null;
  const now = Date.now();
  if (!force && modeCache.at && now - modeCache.at < 4000) return modeCache.mode;
  let kind: IrixModeKind | null = null;
  try {
    const res = await fetch(`${config.apiBaseUrl}/api/mode`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    const payload = (await res.json().catch(() => null)) as
      | { status?: number; data?: { mode?: string } }
      | null;
    const raw = payload?.data?.mode;
    if (raw === 'backend' || raw === 'daemon') kind = raw;
  } catch {
    kind = null;
  }
  modeCache = { at: now, mode: kind };
  return kind;
}

/** 该路径是否由 backend（管理后端）自己提供（不转发给 Daemon）。 */
export function isBackendHostedPath(path: string): boolean {
  return (
    path === '/api/mode' ||
    path.startsWith('/api/backend/') ||
    path.startsWith('/api/accounts') ||
    path.startsWith('/api/auth/') ||
    path.startsWith('/api/audit/actions') ||
    path.startsWith('/api/devices')
  );
}

function extractDaemonId(options: IrixRequestOptions): string {
  const fromQuery = options.query?.daemonId;
  if (fromQuery !== undefined && fromQuery !== null && String(fromQuery) !== '') return String(fromQuery);
  const body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof URLSearchParams)) {
    const value = (body as Record<string, unknown>).daemonId;
    if (value !== undefined && value !== null && String(value) !== '') return String(value);
  }
  return '';
}

/**
 * backend 模式下的「节点域路径」改写：请求指向后端代理，由后端带凭据转发给节点。
 * 带 `daemonId`（query 或 JSON body）→ 指定节点；
 * 不带 `daemonId` → 走后端「自动分配」（占位 id = `auto`，后端挑一台可达的 Daemon）。
 */
function backendProxyRewrite(
  path: string,
  options: IrixRequestOptions,
): { path: string; query: QueryInput | undefined } | null {
  if (isBackendHostedPath(path)) return null;
  const daemonId = extractDaemonId(options) || 'auto';
  const query: QueryInput = { ...(options.query ?? {}) };
  delete query.daemonId;
  return {
    path: `/api/backend/proxy/${encodeURIComponent(daemonId)}${path}`,
    query,
  };
}

/**
 * 唯一出站入口：注入会话令牌、解析 {status,data,time} 信封、把中文错误消息抛成 IrixError。
 * 只能在服务端（RSC / Route Handler / Server Action）调用。
 *
 * **Web 控制台只连管理后端（backend 模式）**，节点由后端连接：
 *  - 后端自带路径（/api/mode、/api/backend/*、/api/accounts*、/api/auth/*、/api/audit/actions*）直接请求；
 *  - 其余节点域路径（/api/instance、/api/files/list、/api/container/*、/api/bastille/*、/api/frp/*…）一律
 *    改写为 `/api/backend/proxy/{daemonId}/<原路径>`（带 daemonId 时）或
 *    `/api/backend/proxy/auto/<原路径>`（不带时由后端自动分配一台可用 Daemon）。
 *  - 若被连接的并不是管理后端：节点域调用直接报错（不再支持 Web 直连 Daemon）。
 */
export async function irixFetch<T>(
  path: string,
  options: IrixRequestOptions = {},
): Promise<T> {
  const config = getIrixConfig();
  if (!config.apiBaseUrl) {
    throw new IrixError(
      '尚未配置 IriX-Node 后端地址：请编辑 irix.config.ts 的 apiBaseUrl，或设置环境变量 IRIX_API_BASE_URL',
      428,
    );
  }

  let requestPath = path;
  let requestQuery = options.query;
  if (!isBackendHostedPath(path)) {
    const kind = await detectModeKind();
    if (kind !== 'backend') {
      throw new IrixError(
        'Web 控制台只支持连接管理后端（-mode backend）：请把 IRIX_API_BASE_URL 指向管理后端，节点由后端连接。',
        421,
      );
    }
    const rewritten = backendProxyRewrite(path, options);
    if (rewritten) {
      requestPath = rewritten.path;
      requestQuery = rewritten.query;
    }
  }

  const method = options.method ?? 'GET';
  const url = buildUrl(config.apiBaseUrl, requestPath, requestQuery);
  const headers: Record<string, string> = { Accept: 'application/json' };

  const token = options.token === undefined ? await readSessionToken() : options.token;
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.rawBody) {
    headers['Content-Type'] = options.rawBody.contentType;
    body = options.rawBody.data ?? undefined;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    const init: RequestInit & { duplex?: 'half' } = {
      method,
      headers,
      body,
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(resolveTimeout(options.timeoutMs)),
    };
    if (body && typeof body !== 'string') init.duplex = 'half';

    response = await fetch(url, init);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new IrixError(`无法连接 IriX-Node（${config.apiBaseUrl}）：${reason}`, 502);
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  const envelope = payload as { status?: number; data?: unknown } | null;

  if (!response.ok) {
    const message =
      typeof envelope?.data === 'string'
        ? envelope.data
        : text.trim() || `HTTP ${response.status}`;
    throw new IrixError(message, response.status);
  }

  if (envelope && typeof envelope.status === 'number' && envelope.status !== 200) {
    throw new IrixError(
      typeof envelope.data === 'string' ? envelope.data : `后端返回状态 ${envelope.status}`,
      envelope.status,
    );
  }

  return (envelope?.data ?? payload) as T;
}

/** 按端点表调用，自动填充路径参数与默认方法 */
export async function irixRequest<T>(
  key: EndpointKey,
  options: IrixRequestOptions = {},
): Promise<T> {
  const endpoint = endpoints[key];
  return irixFetch<T>(buildPath(key, options.params), {
    ...options,
    method: options.method ?? endpoint.method,
  });
}

/** 布局用：拿当前账户，失败一律降级为 null，避免拖慢整页渲染 */
export async function fetchAccount(): Promise<IrixAccount | null> {
  try {
    return await irixRequest<IrixAccount>('accountMe', { timeoutMs: 3000 });
  } catch {
    return null;
  }
}

export type ProbeResult = {
  ok: boolean;
  latencyMs: number;
  mode?: IrixMode;
  error?: string;
};

/** 连通性探测：GET /api/mode（公开端点，无需会话） */
export async function probeMode(): Promise<ProbeResult> {
  const startedAt = Date.now();
  try {
    const mode = await irixRequest<IrixMode>('mode', { token: null, timeoutMs: 4000 });
    return { ok: true, latencyMs: Date.now() - startedAt, mode };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof IrixError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}
