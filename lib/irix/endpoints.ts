/**
 * IriX-Node 端点表（路径逐条对照 Apifox 文档）。
 *
 * - path 用 `{name}` 表示路径参数，交给 buildPath() 填充
 * - upstream 用于少数「上游路径带结尾斜杠」的接口（BFF 路由无法区分 /api/files 与 /api/files/）
 * - BFF 代理只放行这里登记过的方法 + 路径组合
 */
export type EndpointMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export type EndpointDef = {
  method: EndpointMethod;
  path: string;
  upstream?: string;
  group: string;
};

export const endpoints = {
  // ── 概览 / 运行模式 ────────────────────────────────────────────────
  mode: { method: 'GET', path: '/api/mode', group: '概览' },
  overview: { method: 'GET', path: '/api/overview', group: '概览' },
  load: { method: 'GET', path: '/api/load', group: '概览' },
  modeSwitch: { method: 'POST', path: '/api/mode/switch', group: '概览' },
  timeStatus: { method: 'GET', path: '/api/time', group: '概览' },
  timeSync: { method: 'POST', path: '/api/time/sync', group: '概览' },
  auditLog: { method: 'GET', path: '/api/audit/log', group: '概览' },
  // 节点资源趋势（仅 daemon 模式）：每分钟 CPU/内存使用率采样，24 小时环形保留
  hostMetrics: { method: 'GET', path: '/api/host/metrics', group: '概览' },
  // 前端动作审计（仅管理后端 backend 模式；节点模式无此路由，上报层会自动停用）
  auditActionsSubmit: { method: 'POST', path: '/api/audit/actions', group: '审计' },
  auditActionsList: { method: 'GET', path: '/api/audit/actions', group: '审计' },
  auditActionsCatalog: { method: 'GET', path: '/api/audit/actions/catalog', group: '审计' },

  // ── 账户 ──────────────────────────────────────────────────────────
  login: { method: 'POST', path: '/api/auth/login', group: '账户' },
  logout: { method: 'POST', path: '/api/auth/logout', group: '账户' },
  accountMe: { method: 'GET', path: '/api/accounts/me', group: '账户' },
  accountCatalog: { method: 'GET', path: '/api/accounts/catalog', group: '账户' },
  accountsList: { method: 'GET', path: '/api/accounts', group: '账户' },
  accountCreate: { method: 'POST', path: '/api/accounts', group: '账户' },
  accountDelete: { method: 'DELETE', path: '/api/accounts', group: '账户' },
  accountPassword: { method: 'PUT', path: '/api/accounts/password', group: '账户' },
  accountPermissions: { method: 'PUT', path: '/api/accounts/permissions', group: '账户' },

  // ── 实例 ──────────────────────────────────────────────────────────
  instanceList: { method: 'GET', path: '/api/service/remote_service_instances', group: '实例' },
  instanceDetail: { method: 'GET', path: '/api/instance', group: '实例' },
  instanceCreate: { method: 'POST', path: '/api/instance', group: '实例' },
  instanceUpdate: { method: 'PUT', path: '/api/instance', group: '实例' },
  instanceDelete: { method: 'DELETE', path: '/api/instance', group: '实例' },
  instanceOpen: { method: 'GET', path: '/api/protected_instance/open', group: '实例' },
  instanceStop: { method: 'GET', path: '/api/protected_instance/stop', group: '实例' },
  instanceRestart: { method: 'GET', path: '/api/protected_instance/restart', group: '实例' },
  instanceKill: { method: 'GET', path: '/api/protected_instance/kill', group: '实例' },
  instanceCommand: { method: 'GET', path: '/api/protected_instance/command', group: '实例' },
  instanceOutputLog: { method: 'GET', path: '/api/protected_instance/outputlog', group: '实例' },
  instanceLogs: { method: 'GET', path: '/api/instance/logs', group: '实例' },
  instanceLogsClear: { method: 'DELETE', path: '/api/instance/logs', group: '实例' },
  instanceLogQuery: { method: 'GET', path: '/api/instance/logs/query', group: '实例' },
  instanceStats: { method: 'GET', path: '/api/instance/stats', group: '实例' },
  instanceMetrics: { method: 'GET', path: '/api/instance/metrics', group: '实例' },
  instancePlugins: { method: 'GET', path: '/api/instance/plugins', group: '实例' },
  instanceSyncList: { method: 'GET', path: '/api/instance/sync/list', group: '实例' },
  instanceSnapshot: { method: 'POST', path: '/api/instance/snapshot', group: '实例' },
  instanceSnapshotProgress: { method: 'GET', path: '/api/instance/snapshot-progress', group: '实例' },
  instanceRestore: { method: 'POST', path: '/api/instance/restore', group: '实例' },
  instanceBackups: { method: 'GET', path: '/api/instance/backups', group: '实例' },
  instanceBackupDelete: { method: 'DELETE', path: '/api/instance/backups', group: '实例' },
  instanceBackupDownload: { method: 'POST', path: '/api/instance/backups/download', group: '实例' },
  instanceDownloadCore: { method: 'POST', path: '/api/instance/download-core', group: '实例' },
  instanceDownloadCoreProgress: {
    method: 'GET',
    path: '/api/instance/download-core-progress',
    group: '实例',
  },

  // ── 文件 / 回收站 ─────────────────────────────────────────────────
  filesList: { method: 'GET', path: '/api/files/list', group: '文件' },
  // 上游是 PUT /api/files/（结尾斜杠），BFF 路径去掉斜杠后用 upstream 还原
  fileReadWrite: { method: 'PUT', path: '/api/files', upstream: '/api/files/', group: '文件' },
  fileDelete: { method: 'DELETE', path: '/api/files', group: '文件' },
  fileMove: { method: 'PUT', path: '/api/files/move', group: '文件' },
  fileCopy: { method: 'POST', path: '/api/files/copy', group: '文件' },
  fileCompress: { method: 'POST', path: '/api/files/compress', group: '文件' },
  fileMkdir: { method: 'POST', path: '/api/files/mkdir', group: '文件' },
  fileTouch: { method: 'POST', path: '/api/files/touch', group: '文件' },
  fileDownloadTicket: { method: 'POST', path: '/api/files/download', group: '文件' },
  fileUploadTicket: { method: 'POST', path: '/api/files/upload', group: '文件' },
  fileTrash: { method: 'POST', path: '/api/files/trash', group: '文件' },
  trashList: { method: 'GET', path: '/api/files/trash/list', group: '回收站' },
  trashRestore: { method: 'POST', path: '/api/files/trash/restore', group: '回收站' },
  trashEmpty: { method: 'POST', path: '/api/files/trash/empty', group: '回收站' },

  // ── 容器 ──────────────────────────────────────────────────────────
  containerInfo: { method: 'GET', path: '/api/container/info', group: '容器' },
  containerList: { method: 'GET', path: '/api/container/ps', group: '容器' },
  containerCreate: { method: 'POST', path: '/api/container/create', group: '容器' },
  containerStart: { method: 'POST', path: '/api/container/{id}/start', group: '容器' },
  containerStop: { method: 'POST', path: '/api/container/{id}/stop', group: '容器' },
  containerRestart: { method: 'POST', path: '/api/container/{id}/restart', group: '容器' },
  containerKill: { method: 'POST', path: '/api/container/{id}/kill', group: '容器' },
  containerRemove: { method: 'DELETE', path: '/api/container/{id}', group: '容器' },
  containerLogs: { method: 'GET', path: '/api/container/{id}/logs', group: '容器' },
  containerExec: { method: 'POST', path: '/api/container/{id}/exec', group: '容器' },
  containerStats: { method: 'GET', path: '/api/container/{id}/stats', group: '容器' },
  containerClone: { method: 'POST', path: '/api/container/{id}/clone', group: '容器' },
  containerExport: { method: 'POST', path: '/api/container/{id}/export', group: '容器' },
  containerLimits: { method: 'POST', path: '/api/container/{id}/limits', group: '容器' },
  imageList: { method: 'GET', path: '/api/image/list', group: '容器' },
  imagePull: { method: 'POST', path: '/api/image/pull', group: '容器' },
  imageBuild: { method: 'POST', path: '/api/image/build', group: '容器' },
  imageBuildProgress: { method: 'GET', path: '/api/image/build-progress', group: '容器' },
  imageRemove: { method: 'DELETE', path: '/api/image/{name}', group: '容器' },
  imageImport: { method: 'POST', path: '/api/image/import', group: '容器' },
  volumeList: { method: 'GET', path: '/api/volume/list', group: '容器' },
  volumeRemove: { method: 'DELETE', path: '/api/volume/{name}', group: '容器' },
  networkList: { method: 'GET', path: '/api/network/list', group: '容器' },
  archiveCreate: { method: 'POST', path: '/api/container/archive', group: '容器' },
  archiveUpload: { method: 'POST', path: '/api/container/archive/upload', group: '容器' },
  archiveRestore: { method: 'POST', path: '/api/container/archive/restore', group: '容器' },
  archiveDownload: {
    method: 'GET',
    path: '/api/container/archive',
    group: '容器',
  },

  // ── FRP 隧道 ─────────────────────────────────────────────────────
  frpStatus: { method: 'GET', path: '/api/frp/status', group: 'FRP' },
  frpTunnelCreate: { method: 'POST', path: '/api/frp/tunnels', group: 'FRP' },
  frpTunnelStart: { method: 'POST', path: '/api/frp/tunnels/{id}/start', group: 'FRP' },
  frpTunnelStop: { method: 'POST', path: '/api/frp/tunnels/{id}/stop', group: 'FRP' },
  frpTunnelRemove: { method: 'DELETE', path: '/api/frp/tunnels/{id}', group: 'FRP' },
  frpTunnelLogs: { method: 'GET', path: '/api/frp/tunnels/{id}/logs', group: 'FRP' },
  frpBinary: { method: 'POST', path: '/api/frp/binary', group: 'FRP' },

  // ── 运行时 ────────────────────────────────────────────────────────
  javaRuntimes: { method: 'GET', path: '/api/runtime/java', group: '运行时' },
  javaUninstall: { method: 'DELETE', path: '/api/runtime/java', group: '运行时' },
  javaInstall: { method: 'POST', path: '/api/runtime/java/install', group: '运行时' },
  javaInstallProgress: { method: 'GET', path: '/api/runtime/java/install-progress', group: '运行时' },

  // ── 集群 / 管理后端 ───────────────────────────────────────────────
  clusterStatus: { method: 'GET', path: '/api/cluster/status', group: '集群' },
  clusterPeers: { method: 'GET', path: '/api/cluster/peers', group: '集群' },
  clusterFiles: { method: 'GET', path: '/api/cluster/files/list', group: '集群' },
  backendOverview: { method: 'GET', path: '/api/backend/overview', group: '集群' },
  backendDaemons: { method: 'GET', path: '/api/backend/daemons', group: '集群' },
  backendInstances: { method: 'GET', path: '/api/backend/instances', group: '集群' },
  backendDaemonDetail: { method: 'GET', path: '/api/backend/daemons/{id}', group: '集群' },
  backendDaemonTrend: { method: 'GET', path: '/api/backend/daemons/{id}/trend', group: '集群' },
  backendDaemonAdd: { method: 'POST', path: '/api/backend/daemons', group: '集群' },
  backendDaemonDelete: { method: 'DELETE', path: '/api/backend/daemons', group: '集群' },
  backendDaemonRefresh: { method: 'POST', path: '/api/backend/daemons/refresh', group: '集群' },
  backendDiscover: { method: 'GET', path: '/api/backend/discover', group: '集群' },

  // ── 保险库 ────────────────────────────────────────────────────────
  vaultStatus: { method: 'GET', path: '/api/vault/status', group: '保险库' },
  vaultLock: { method: 'POST', path: '/api/vault/lock', group: '保险库' },

  // ── 配对与发现 ────────────────────────────────────────────────────
  pairStatus: { method: 'GET', path: '/api/pair/status', group: '配对' },
  pairCode: { method: 'POST', path: '/api/pair/code', group: '配对' },
  pairRevoke: { method: 'DELETE', path: '/api/pair/backends', group: '配对' },
  pairVerify: { method: 'GET', path: '/api/pair/verify', group: '配对' },
  pairClaim: { method: 'POST', path: '/api/pair/claim', group: '配对' },

  // ── DDoS / CC 防御 ────────────────────────────────────────────────
  defenseStatus: { method: 'GET', path: '/api/defense/status', group: '防御' },
  defenseBan: { method: 'POST', path: '/api/defense/ban', group: '防御' },
  defenseUnban: { method: 'DELETE', path: '/api/defense/ban', group: '防御' },

  // ── Bastille（FreeBSD jail） ──────────────────────────────────────
  bastilleReleases: { method: 'GET', path: '/api/bastille/releases', group: 'Jail' },
  bastilleList: { method: 'GET', path: '/api/bastille/jails', group: 'Jail' },
  bastilleCreate: { method: 'POST', path: '/api/bastille/jails/create', group: 'Jail' },
  bastilleStart: { method: 'POST', path: '/api/bastille/jails/{name}/start', group: 'Jail' },
  bastilleStop: { method: 'POST', path: '/api/bastille/jails/{name}/stop', group: 'Jail' },
  bastilleRestart: { method: 'POST', path: '/api/bastille/jails/{name}/restart', group: 'Jail' },
  bastilleDestroy: { method: 'POST', path: '/api/bastille/jails/{name}/destroy', group: 'Jail' },
  bastilleConsole: { method: 'GET', path: '/api/bastille/jails/{name}/console', group: 'Jail' },
  bastilleCmd: { method: 'POST', path: '/api/bastille/jails/{name}/cmd', group: 'Jail' },
  bastilleForwards: { method: 'GET', path: '/api/bastille/rdr', group: 'Jail' },
  bastilleForwardAdd: { method: 'POST', path: '/api/bastille/rdr', group: 'Jail' },
  bastilleForwardRemove: { method: 'DELETE', path: '/api/bastille/rdr', group: 'Jail' },
  bastilleFiles: { method: 'GET', path: '/api/bastille/jails/{name}/files', group: 'Jail' },
  bastilleFileRead: { method: 'GET', path: '/api/bastille/jails/{name}/files/content', group: 'Jail' },
  bastilleFileWrite: { method: 'PUT', path: '/api/bastille/jails/{name}/files/content', group: 'Jail' },
  bastilleMkdir: { method: 'POST', path: '/api/bastille/jails/{name}/files/mkdir', group: 'Jail' },
  bastilleTouch: { method: 'POST', path: '/api/bastille/jails/{name}/files/touch', group: 'Jail' },
  bastilleFileDelete: { method: 'DELETE', path: '/api/bastille/jails/{name}/files', group: 'Jail' },
} as const satisfies Record<string, EndpointDef>;

export type EndpointKey = keyof typeof endpoints;

const PATH_PARAM = /^\{[a-zA-Z]+\}$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toRegex(path: string): RegExp {
  const body = path
    .split('/')
    .map((segment) => (PATH_PARAM.test(segment) ? '[^/]+' : escapeRegExp(segment)))
    .join('/');
  return new RegExp(`^${body}/?$`);
}

const MATCHERS = (Object.keys(endpoints) as EndpointKey[]).map((key) => ({
  key,
  method: endpoints[key].method,
  regex: toRegex(endpoints[key].path),
}));

/** 按方法 + 路径匹配端点，用于 BFF 白名单 */
export function matchEndpoint(method: string, pathname: string): EndpointKey | null {
  const upper = method.toUpperCase();
  for (const matcher of MATCHERS) {
    if (matcher.method !== upper) continue;
    if (matcher.regex.test(pathname)) return matcher.key;
  }
  return null;
}

/** 把 `{id}` 之类的占位符替换成真实值 */
export function fillPath(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z]+)\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === null) {
      throw new Error(`缺少路径参数 ${name}`);
    }
    return encodeURIComponent(String(value));
  });
}

/** 端点 + 路径参数 → 上游真实路径（处理结尾斜杠等特例） */
export function buildPath(key: EndpointKey, params?: Record<string, string | number>): string {
  const def = endpoints[key] as EndpointDef;
  return fillPath(def.upstream ?? def.path, params);
}

/** 按分组聚合，供设置页展示 */
export function groupedEndpoints(): Array<{ group: string; items: Array<[string, EndpointDef]> }> {
  const buckets = new Map<string, Array<[string, EndpointDef]>>();
  for (const [key, def] of Object.entries(endpoints) as Array<[string, EndpointDef]>) {
    const list = buckets.get(def.group) ?? [];
    list.push([key, def]);
    buckets.set(def.group, list);
  }
  return [...buckets.entries()].map(([group, items]) => ({ group, items }));
}
