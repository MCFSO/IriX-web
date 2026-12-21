import fileConfig from '@/irix.config';

export type ConfigSource = 'env' | 'file' | 'empty';

export type ResolvedConfig = {
  apiBaseUrl: string;
  timeoutMs: number;
  secureCookie: boolean;
  /** 实时控制台 WebSocket 开关（IRIX_CONSOLE_WS=0 可关闭，回退轮询） */
  wsEnabled: boolean;
  /** 浏览器可直连的 WS 基地址（默认由 apiBaseUrl 推导） */
  wsBaseUrl: string;
  isConfigured: boolean;
  sources: {
    apiBaseUrl: ConfigSource;
    timeoutMs: ConfigSource;
  };
};

function readEnv(key: string): string | undefined {
  try {
    const value = process.env?.[key];
    return value && value.trim() ? value.trim() : undefined;
  } catch {
    return undefined;
  }
}

function normalizeBaseUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  const withScheme = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  return withScheme.replace(/\/+$/, '');
}

function pick(
  envKey: string,
  fileValue: string | number | undefined,
): { value: string; source: ConfigSource } {
  const fromEnv = readEnv(envKey);
  if (fromEnv !== undefined) return { value: fromEnv, source: 'env' };
  const fromFile =
    fileValue === undefined || fileValue === null ? '' : String(fileValue).trim();
  if (fromFile) return { value: fromFile, source: 'file' };
  return { value: '', source: 'empty' };
}

/** http(s) → ws(s)，用于浏览器直连节点控制台 WebSocket */
function toWsBase(baseUrl: string): string {
  if (!baseUrl) return '';
  return baseUrl.replace(/^http/i, (scheme) => (scheme.toLowerCase() === 'https' ? 'wss' : 'ws'));
}

/**
 * 连接配置解析顺序：运行时环境变量 > irix.config.ts > 空。
 * 每次调用都重新读取，Cloudflare Workers 上改 var/secret 后无需改代码。
 */
export function getIrixConfig(): ResolvedConfig {
  const base = pick('IRIX_API_BASE_URL', fileConfig.apiBaseUrl);
  const timeout = pick('IRIX_TIMEOUT_MS', fileConfig.timeoutMs);

  const parsedTimeout = Number(timeout.value);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 10000;

  const secureFlag = (readEnv('IRIX_COOKIE_SECURE') ?? readEnv('COOKIE_SECURE') ?? '').toLowerCase();
  const apiBaseUrl = normalizeBaseUrl(base.value);

  const wsFlag = (readEnv('IRIX_CONSOLE_WS') ?? '1').toLowerCase();
  const wsBase = normalizeBaseUrl(readEnv('IRIX_WS_BASE_URL') ?? '');

  return {
    apiBaseUrl,
    timeoutMs,
    secureCookie: secureFlag === '1' || secureFlag === 'true',
    // 默认开启；显式 IRIX_CONSOLE_WS=0/false/off 则只用轮询
    wsEnabled: !['0', 'false', 'off', 'no'].includes(wsFlag),
    wsBaseUrl: wsBase ? toWsBase(wsBase) : toWsBase(apiBaseUrl),
    isConfigured: Boolean(apiBaseUrl),
    sources: {
      apiBaseUrl: base.source,
      timeoutMs: timeout.source,
    },
  };
}
