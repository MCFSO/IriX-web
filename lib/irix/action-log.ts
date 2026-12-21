'use client';

/**
 * 前端动作审计上报（docs/audit-actions.md）。
 *
 * 只发给**管理后端**（-mode backend）：节点（daemon）模式没有这组接口。
 * 浏览器侧先调 BFF `/api/irix/api/audit/actions`（endpoints.ts 已登记），
 * 由 BFF 补会话令牌转发；身份由服务端从会话补齐，前端只报动作本身。
 *
 * 采集点：lib/irix/browser.ts 的 callIrix()。所有业务写操作（POST/PUT/DELETE）
 * 以及会改变状态的 GET（实例启停/命令）都在这里统一入队，页面组件无需逐个埋点。
 * 队列有界、批量上报、失败回队重试；审计失败绝不影响业务请求。
 */

import type { IrixActionAuditEntry } from './types';

const AUDIT_PATH = '/api/audit/actions';
const MAX_QUEUE = 200;
const BATCH_SIZE = 20;
const FLUSH_DELAY_MS = 3000;
const RETRY_DELAY_MS = 30000;
const MAX_ACTION_LEN = 128;
const MAX_TARGET_LEN = 256;
const MAX_CONTENT_LEN = 512;
const MAX_DETAIL_LEN = 1024;

type AuditModeState = 'unknown' | 'enabled' | 'disabled';

export type IrixActionCapture = {
  action: string;
  target?: string;
  content?: string;
  meta?: Record<string, unknown>;
  page: string;
  time: number;
};

let modeState: AuditModeState = 'unknown';
let queue: IrixActionAuditEntry[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let failures = 0;
let listenersInstalled = false;

function clip(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1))}…`;
}

function normalizePath(path: string): string {
  const cut = path.split('?')[0] ?? path;
  if (!cut || cut === '/') return '/';
  return cut.replace(/\/+$/, '') || '/';
}

/** 按 UTF-8 字节数截断（事件代码 ≤128 字节，服务端校验字节长度）。 */
function clipBytes(value: string, maxBytes: number): string {
  const text = value.trim();
  if (typeof TextEncoder === 'undefined') return clip(text, maxBytes);
  const encoder = new TextEncoder();
  if (encoder.encode(text).length <= maxBytes) return text;
  let out = '';
  let used = 0;
  for (const ch of text) {
    const size = encoder.encode(ch).length;
    if (used + size > Math.max(0, maxBytes - 3)) break;
    out += ch;
    used += size;
  }
  return `${out}…`;
}

/** 动作名映射表：精确匹配「方法 + 路径」→ 可读动作标识。 */
const ACTION_TABLE: Array<[string, string, string]> = [
  ['GET', '/api/protected_instance/open', 'instance.start'],
  ['GET', '/api/protected_instance/stop', 'instance.stop'],
  ['GET', '/api/protected_instance/restart', 'instance.restart'],
  ['GET', '/api/protected_instance/kill', 'instance.kill'],
  ['GET', '/api/protected_instance/command', 'instance.command'],
  ['POST', '/api/instance', 'instance.create'],
  ['PUT', '/api/instance', 'instance.update'],
  ['DELETE', '/api/instance', 'instance.delete'],
  ['POST', '/api/instance/import', 'instance.import'],
  ['POST', '/api/instance/snapshot', 'instance.snapshot'],
  ['POST', '/api/instance/restore', 'instance.restore'],
  ['POST', '/api/instance/download-core', 'instance.downloadCore'],
  ['DELETE', '/api/instance/logs', 'instance.logs.clear'],
  ['PUT', '/api/files', 'files.write'],
  ['DELETE', '/api/files', 'files.delete'],
  ['PUT', '/api/files/move', 'files.move'],
  ['POST', '/api/files/copy', 'files.copy'],
  ['POST', '/api/files/compress', 'files.compress'],
  ['POST', '/api/files/mkdir', 'files.mkdir'],
  ['POST', '/api/files/touch', 'files.touch'],
  ['POST', '/api/files/download', 'files.download'],
  ['POST', '/api/files/upload', 'files.upload'],
  ['POST', '/api/files/trash', 'files.trash'],
  ['POST', '/api/files/trash/restore', 'files.trash.restore'],
  ['POST', '/api/files/trash/empty', 'files.trash.empty'],
  ['GET', '/api/files/list', 'files.list'],
  ['GET', '/api/instance/logs', 'instance.logs'],
  ['GET', '/api/instance/backups', 'instance.backups'],
  ['POST', '/api/accounts', 'account.create'],
  ['DELETE', '/api/accounts', 'account.delete'],
  ['PUT', '/api/accounts/password', 'account.password'],
  ['PUT', '/api/accounts/permissions', 'account.permissions'],
  ['PUT', '/api/accounts/device-policy', 'account.devicePolicy'],
  ['DELETE', '/api/accounts/devices', 'account.deviceDelete'],
  ['POST', '/api/auth/logout', 'auth.logout'],
  ['POST', '/api/auth/devices', 'auth.deviceRegister'],
  ['POST', '/api/auth/devices/revoke', 'auth.deviceRevoke'],
  ['POST', '/api/mode/switch', 'mode.switch'],
  ['POST', '/api/time/sync', 'time.sync'],
  ['POST', '/api/defense/ban', 'defense.ban'],
  ['DELETE', '/api/defense/ban', 'defense.unban'],
  ['POST', '/api/pair/code', 'pair.rotateCode'],
  ['DELETE', '/api/pair/backends', 'pair.revoke'],
  ['POST', '/api/pair/claim', 'pair.claim'],
  ['POST', '/api/backend/daemons', 'backend.daemon.add'],
  ['DELETE', '/api/backend/daemons', 'backend.daemon.remove'],
  ['POST', '/api/backend/daemons/refresh', 'backend.daemon.refresh'],
  ['POST', '/api/runtime/java/install', 'runtime.java.install'],
  ['DELETE', '/api/runtime/java', 'runtime.java.uninstall'],
  ['POST', '/api/vault/lock', 'vault.lock'],
  ['POST', '/api/frp/tunnels', 'frp.tunnel.create'],
  ['POST', '/api/frp/binary', 'frp.binary.upload'],
  ['POST', '/api/container/create', 'container.create'],
  ['POST', '/api/image/pull', 'image.pull'],
  ['POST', '/api/image/build', 'image.build'],
  ['POST', '/api/image/import', 'image.import'],
  ['POST', '/api/bastille/jails/create', 'jail.create'],
];

/** 会改变状态但走 GET 的节点端点（必须记）。 */
const GET_WRITE_PREFIXES = ['/api/protected_instance/'];

/** 值得审计的只读浏览动作（GET）：用户主动打开某页/目录时记录，后台轮询不记。 */
const READ_AUDIT_PATHS: Record<string, string> = {
  '/api/files/list': 'files.list',
  '/api/instance/logs': 'instance.logs',
  '/api/instance/backups': 'instance.backups',
};

/** 带路径参数/方法区分的端点 → 动作代码（正则匹配规范化后的路径）。 */
const ACTION_PATTERNS: Array<[string, RegExp, string]> = [
  ['POST', /^\/api\/container\/[^/]+\/start$/, 'container.start'],
  ['POST', /^\/api\/container\/[^/]+\/stop$/, 'container.stop'],
  ['POST', /^\/api\/container\/[^/]+\/restart$/, 'container.restart'],
  ['POST', /^\/api\/container\/[^/]+\/kill$/, 'container.kill'],
  ['POST', /^\/api\/container\/[^/]+\/exec$/, 'container.exec'],
  ['POST', /^\/api\/container\/[^/]+\/clone$/, 'container.clone'],
  ['POST', /^\/api\/container\/[^/]+\/export$/, 'container.export'],
  ['POST', /^\/api\/container\/[^/]+\/limits$/, 'container.limits'],
  ['DELETE', /^\/api\/container\/[^/]+$/, 'container.remove'],
  ['DELETE', /^\/api\/image\/[^/]+$/, 'image.remove'],
  ['POST', /^\/api\/frp\/tunnels\/[^/]+\/start$/, 'frp.tunnel.start'],
  ['POST', /^\/api\/frp\/tunnels\/[^/]+\/stop$/, 'frp.tunnel.stop'],
  ['DELETE', /^\/api\/frp\/tunnels\/[^/]+$/, 'frp.tunnel.remove'],
  ['POST', /^\/api\/bastille\/jails\/[^/]+\/start$/, 'jail.start'],
  ['POST', /^\/api\/bastille\/jails\/[^/]+\/stop$/, 'jail.stop'],
  ['POST', /^\/api\/bastille\/jails\/[^/]+\/restart$/, 'jail.restart'],
  ['POST', /^\/api\/bastille\/jails\/[^/]+\/destroy$/, 'jail.destroy'],
  ['POST', /^\/api\/bastille\/jails\/[^/]+\/cmd$/, 'jail.cmd'],
  ['PUT', /^\/api\/bastille\/jails\/[^/]+\/files\/content$/, 'jail.fileWrite'],
  ['DELETE', /^\/api\/bastille\/jails\/[^/]+\/files$/, 'jail.fileDelete'],
];

/** 判定一次 callIrix 是否属于要上报的「业务动作」。 */
export function isAuditableIrixCall(method: string, path: string): boolean {
  const normalized = normalizePath(path);
  if (normalized === AUDIT_PATH) return false;
  if (normalized === '/api/auth/device/challenge') return false;
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') {
    // 节点把实例启停/命令做成了 GET —— 这些是写动作，必须记。
    if (GET_WRITE_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return true;
    // 少量只读浏览动作（浏览文件目录、查看实例历史日志/备份列表）也记一条低风险事件。
    return normalized in READ_AUDIT_PATHS;
  }
  return true;
}

/** 由「方法 + 路径」推导事件代码（未登记的组合退化为 `method path`）。 */
export function describeIrixAction(method: string, path: string): string {
  const m = method.toUpperCase();
  const normalized = normalizePath(path);
  const hit = ACTION_TABLE.find(([mb, mbPath]) => mb === m && mbPath === normalized);
  if (hit) return hit[2];
  if (m === 'GET' && READ_AUDIT_PATHS[normalized]) return READ_AUDIT_PATHS[normalized];
  const pattern = ACTION_PATTERNS.find(([mb, re]) => mb === m && re.test(normalized));
  if (pattern) return pattern[2];
  return `${m.toLowerCase()} ${normalized}`;
}

function asText(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function extractTarget(
  query?: Record<string, string | number | undefined | null>,
  body?: unknown,
): string | undefined {
  const fromQuery = query as Record<string, unknown> | undefined;
  const fromBody =
    body && typeof body === 'object' && !(body instanceof FormData)
      ? (body as Record<string, unknown>)
      : undefined;
  const keys = [
    'nickname',
    'instanceName',
    'instance_name',
    'name',
    'username',
    'uuid',
    'path',
    'daemonId',
    'id',
    'file',
    'filename',
  ];
  for (const key of keys) {
    const value = asText(fromQuery?.[key]) ?? asText(fromBody?.[key]);
    if (value) return clip(value, MAX_TARGET_LEN);
  }
  return undefined;
}

/** 操作内容/路径：优先命令文本，其次文件路径。 */
function extractContent(
  query?: Record<string, string | number | undefined | null>,
  body?: unknown,
): string | undefined {
  const fromQuery = query as Record<string, unknown> | undefined;
  const fromBody =
    body && typeof body === 'object' && !(body instanceof FormData)
      ? (body as Record<string, unknown>)
      : undefined;
  for (const key of ['command', 'cmd', 'path', 'file', 'filename']) {
    const value = asText(fromQuery?.[key]) ?? asText(fromBody?.[key]);
    if (value) return clip(value, MAX_CONTENT_LEN);
  }
  return undefined;
}

/** 在业务请求发出前调用：返回采集上下文；非动作请求返回 null。 */
export function beginIrixActionAudit(
  method: string,
  path: string,
  query?: Record<string, string | number | undefined | null>,
  body?: unknown,
): IrixActionCapture | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!isAuditableIrixCall(method, path)) return null;
    const normalized = normalizePath(path);
    return {
      action: clipBytes(describeIrixAction(method, path), MAX_ACTION_LEN),
      target: extractTarget(query, body),
      content: extractContent(query, body),
      meta: { method: method.toUpperCase(), path: clip(normalized, 120) },
      page: clip(window.location.pathname || '/', 256),
      time: Date.now(),
    };
  } catch {
    return null;
  }
}

/** 在业务请求完成后调用（成功/失败都记）。 */
export function finishIrixActionAudit(
  capture: IrixActionCapture | null,
  startedAt: number,
  ok: boolean,
  detail?: string,
): void {
  if (!capture) return;
  try {
    const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
    const entry: IrixActionAuditEntry = {
      action: capture.action,
      target: capture.target,
      content: capture.content,
      result: ok ? 'ok' : 'fail',
      detail: detail ? clip(detail, MAX_DETAIL_LEN) : undefined,
      durationMs,
      page: capture.page,
      time: capture.time,
      meta: capture.meta,
    };
    enqueue(entry);
  } catch {
    /* 审计失败不影响业务 */
  }
}

function enqueue(entry: IrixActionAuditEntry): void {
  if (modeState === 'disabled') return;
  queue.push(entry);
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  installListeners();
  if (queue.length >= BATCH_SIZE) void flushActionAudit();
  else scheduleFlush(FLUSH_DELAY_MS);
}

function scheduleFlush(delayMs: number): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushActionAudit();
  }, delayMs);
}

function installListeners(): void {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;
  // 页面离开/切到后台时尽量把队列送出去（keepalive 请求体 ≤64 KiB，批次上限 20 条足够）。
  window.addEventListener('pagehide', () => {
    void flushActionAudit(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushActionAudit(true);
  });
}

async function resolveAuditMode(): Promise<AuditModeState> {
  if (modeState !== 'unknown') return modeState;
  try {
    const res = await fetch('/api/irix/api/mode', { cache: 'no-store' });
    const payload = (await res.json().catch(() => null)) as
      | { status?: number; data?: { mode?: string } }
      | null;
    if (res.ok && payload && payload.status === 200 && payload.data) {
      modeState = payload.data.mode === 'backend' ? 'enabled' : 'disabled';
    }
  } catch {
    /* 探测失败保持 unknown，稍后重试 */
  }
  return modeState;
}

type PostResult = 'ok' | 'disabled' | 'retry';

async function postEntries(entries: IrixActionAuditEntry[], keepalive: boolean): Promise<PostResult> {
  try {
    const res = await fetch(`/api/irix${AUDIT_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries }),
      cache: 'no-store',
      keepalive,
    });
    // 404：连的是节点模式（没有动作审计）；403：非管理员 / 未登录。都不再重试。
    if (res.status === 404 || res.status === 403) return 'disabled';
    // 400：这一批内容被拒绝（例如超限）；丢弃整批，避免毒化队列。
    if (res.status === 400 || res.status === 413) return 'ok';
    const payload = (await res.json().catch(() => null)) as
      | { status?: number; data?: { enabled?: boolean } | string }
      | null;
    if (res.ok && payload && payload.status === 200) {
      if (payload.data && typeof payload.data === 'object' && payload.data.enabled === false) {
        return 'disabled';
      }
      return 'ok';
    }
    return 'retry';
  } catch {
    return 'retry';
  }
}

async function flushActionAudit(keepalive = false): Promise<void> {
  if (flushing || queue.length === 0) return;
  flushing = true;
  try {
    if (modeState === 'unknown') {
      if (!keepalive) {
        const state = await resolveAuditMode();
        if (state === 'disabled') {
          queue = [];
          return;
        }
        if (state === 'unknown') {
          scheduleFlush(RETRY_DELAY_MS);
          return;
        }
      }
    }
    if (modeState === 'disabled') {
      queue = [];
      return;
    }
    const batch = queue.slice(0, BATCH_SIZE);
    const result = await postEntries(batch, keepalive);
    if (result === 'ok') {
      queue.splice(0, batch.length);
      failures = 0;
      if (queue.length > 0) scheduleFlush(keepalive ? 0 : 0);
    } else if (result === 'disabled') {
      modeState = 'disabled';
      queue = [];
    } else {
      failures += 1;
      scheduleFlush(Math.min(RETRY_DELAY_MS * failures, 5 * 60_000));
    }
  } catch {
    failures += 1;
    scheduleFlush(Math.min(RETRY_DELAY_MS * failures, 5 * 60_000));
  } finally {
    flushing = false;
  }
}

/** 立即把队列里剩余的动作发出去（退出登录前调用，确保动作归属到当前账户）。 */
export async function flushIrixActionAudit(): Promise<void> {
  await flushActionAudit(false);
}

/** 清空待上报队列（退出登录时调用，避免把上个会话的动作发到下一个会话名下）。 */
export function resetIrixActionAudit(): void {
  queue = [];
  failures = 0;
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}
