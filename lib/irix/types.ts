/**
 * 依据 Apifox 文档 `IriX-Node` 整理的响应类型。
 * https://r1huwivczo.apifox.cn/llms.txt
 *
 * 后端统一响应体：{ status: number, data: T, time: number }
 * 失败时 data 为中文错误消息字符串，HTTP 状态码非 200。
 */

export type IrixEnvelope<T> = {
  status: number;
  data: T;
  time: number;
};

/** POST /api/auth/login */
export type IrixLoginResult = {
  token: string;
  username: string;
  isAdmin: boolean;
  mustChangePassword: boolean;
  /** unix 毫秒或秒，按后端实际值原样透传 */
  expiresAt: number | string;
};

/** GET /api/accounts/me */
export type IrixAccount = {
  username?: string;
  isAdmin?: boolean;
  permissions?: Record<string, boolean>;
  [key: string]: unknown;
};

/** GET /api/mode */
export type IrixMode = {
  mode: 'daemon' | 'backend';
  version: string;
  hostname: string;
  /** 节点自有时间，unix 毫秒 */
  time: number;
  pairing?: boolean;
  pairingRequired?: boolean;
  daemons?: number;
};

/** GET /api/overview —— 真实字段以节点实现为准（chart 恒为空数组） */
export type IrixOverview = {
  version?: string;
  specifiedDaemonVersion?: string;
  process?: {
    cpu?: number;
    memory?: number;
    cwd?: string;
    [key: string]: unknown;
  };
  record?: {
    logined?: number;
    illegalAccess?: number;
    banips?: number;
    loginFailed?: number;
    [key: string]: unknown;
  };
  /** 节点系统信息（cpuUsage / memUsage / diskusage 均为 0~1 的小数） */
  system?: {
    hostname?: string;
    type?: string;
    platform?: string;
    release?: string;
    version?: string;
    arch?: string;
    uptime?: number;
    cpuUsage?: number;
    memUsage?: number;
    totalmem?: number;
    freemem?: number;
    diskusage?: number;
    disktotal?: number;
    diskused?: number;
    networkDownload?: number;
    networkUpload?: number;
    node?: string;
    time?: number;
    timeQuality?: string;
    timeTrustworthy?: boolean;
    timeUncertainty?: number;
    cwd?: string;
    [key: string]: unknown;
  };
  /** 该版本恒为空数组；保留以便后端将来下采样 */
  chart?: {
    system?: unknown[];
    request?: unknown[];
  };
  remoteCount?: { available?: number; total?: number };
  remote?: Array<{
    uuid?: string;
    ip?: string;
    port?: number;
    prefix?: string;
    available?: boolean;
    remarks?: string;
    version?: string;
    instance?: { total?: number; running?: number };
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
};
export type IrixInstanceConfig = {
  nickname?: string;
  type?: string;
  startCommand?: string;
  stopCommand?: string;
  cwd?: string;
  ie?: string;
  oe?: string;
  createDatetime?: string | number;
  lastDatetime?: string | number;
  [key: string]: unknown;
};

export type IrixInstanceInfo = {
  /** -1 表示未知（未运行/未解析） */
  currentPlayers?: number;
  maxPlayers?: number;
  version?: string;
  [key: string]: unknown;
};

export type IrixProcessInfo = {
  cpu?: number;
  memory?: number;
  /** 字节 */
  totalMemory?: number;
  pid?: number;
  [key: string]: unknown;
};

/** InstanceDetail：config, instanceUuid, started, status, space, info, processInfo */
export type IrixInstanceDetail = {
  instanceUuid: string;
  daemonId?: string;
  /** 管理后端聚合列表附带的节点名称 */
  daemonName?: string;
  /** 注意：真实返回是 0/1 数字 */
  started?: boolean | number;
  /** 0 停止 / 1 运行中 / 2 启动中 / 3 停止中，未知值按数值展示 */
  status?: number;
  /** 工作目录占用空间（字节） */
  space?: number;
  config?: IrixInstanceConfig;
  info?: IrixInstanceInfo;
  processInfo?: IrixProcessInfo;
  [key: string]: unknown;
};

/** GET /api/service/remote_service_instances */
export type IrixInstancePage = {
  maxPage: number;
  pageSize: number;
  page: number;
  total: number;
  data: IrixInstanceDetail[];
};

/** GET /api/files/list */
export type IrixFileEntry = {
  name: string;
  /** 字节 */
  size: number;
  time: string;
  mtime: number;
  mode: string;
  /** 0 = 文件夹，1 = 文件 */
  type: number;
  sha256: string;
};

export type IrixFileList = {
  items: IrixFileEntry[];
  page: number;
  pageSize: number;
  total: number;
  absolutePath: string;
};

// ─────────────────────────────────────────────────────────────────────────────
// 以下类型按 Apifox 文档「补充说明」中的字段整理，未标注的字段保持宽松
// ─────────────────────────────────────────────────────────────────────────────

/** GET /api/load —— 负载调谐状态 */
export type IrixLoad = {
  state?: string;
  since?: number;
  gomaxprocs?: number;
  gcPercent?: number;
  cpuBusy?: number;
  goroutines?: number;
  heapAlloc?: number;
  numCPU?: number;
};

export type IrixTimeServer = {
  name?: string;
  address?: string;
  protocol?: string;
  lastSuccess?: string;
  lastError?: string;
  offsetMillis?: number;
  radiusMillis?: number;
  rttMillis?: number;
  successes?: number;
  failures?: number;
};

/** GET /api/time */
export type IrixTimeStatus = {
  enabled?: boolean;
  quality?: 'synced' | 'holdover' | 'unlocked' | string;
  trustworthy?: boolean;
  now?: string;
  unixMilli?: number;
  lastSync?: string;
  syncAgeSeconds?: number;
  offsetMillis?: number;
  uncertaintyMillis?: number;
  ratePpm?: number;
  steps?: number;
  slews?: number;
  pendingSlewMillis?: number;
  holdoverSeconds?: number;
  intervalSeconds?: number;
  nextSyncInSeconds?: number;
  totalRounds?: number;
  totalSuccess?: number;
  consecutiveFailures?: number;
  lastError?: string;
  servers?: IrixTimeServer[];
};

/** GET /api/defense/status */
export type IrixDefenseStatus = {
  stats?: {
    requests?: number;
    rejected?: number;
    rateLimited?: number;
    headerViolations?: number;
    bannedHits?: number;
    autoIPBans?: number;
    autoUABans?: number;
    globalShed?: number;
    inFlight?: number;
    trackedIPs?: number;
    trackedUserAgents?: number;
  };
  blockedUserAgents?: Array<Record<string, unknown>>;
  blockedIPs?: Array<Record<string, unknown>>;
  topUserAgents?: Array<Record<string, unknown>>;
  headerRules?: unknown[];
  recentEvents?: unknown[];
};

/** GET /api/pair/status */
export type IrixPairStatus = {
  enabled?: boolean;
  discovery?: boolean;
  discoveryPort?: number;
  address?: string;
  requirePairToken?: boolean;
  codeTTLSeconds?: number;
  code?: { valid?: boolean; issuedAt?: number; expiresAt?: number; uses?: number; maxUses?: number };
  backends?: Array<{
    id?: string;
    name?: string;
    version?: string;
    pairedAt?: number;
    lastSeenAt?: number;
    lastIp?: string;
  }>;
  accountAuthRequired?: boolean;
};

/** GET /api/instance/stats */
export type IrixInstanceStats = {
  pid?: number;
  cpuPercent?: number;
  memoryMb?: number;
  networkDownloadBps?: number;
  networkUploadBps?: number;
  uptimeSec?: number;
  players?: number;
  maxPlayers?: number;
  tps?: number;
};

export type IrixMetricSample = {
  time?: number;
  cpu?: number;
  memoryMb?: number;
  downloadBps?: number;
  uploadBps?: number;
};

export type IrixPluginItem = {
  type?: string;
  path?: string;
  fileName?: string;
  size?: number;
  name?: string;
  description?: string;
  version?: string;
  iconBase64?: string;
  configDir?: string;
};

export type IrixBackupItem = {
  fileName?: string;
  size?: number;
  mtime?: number | string;
  path?: string;
};

/** 快照 / 下载核心等异步任务进度 */
export type IrixJobProgress = {
  jobId?: string;
  status?: string;
  percent?: number;
  message?: string;
  archivePath?: string;
  path?: string;
  log?: string[];
  image?: string;
};

/** 下载/上传票据 */
export type IrixTicket = {
  password?: string;
  addr?: string;
  upload_dir?: string;
  fileName?: string;
};

/** GET /api/files/trash/list */
export type IrixTrashItem = {
  id?: string;
  name?: string;
  originalPath?: string;
  trashPath?: string;
  size?: number;
  deletedAt?: number;
};

export type IrixSyncEntry = {
  path?: string;
  size?: number;
  mtime?: string;
  sha256?: string;
  type?: number;
};

// ── 容器 ────────────────────────────────────────────────────────────────────
export type IrixContainerInfo = {
  runtime?: string;
  platform?: string;
  version?: string;
  available?: boolean;
  error?: string;
};

export type IrixContainer = {
  id?: string;
  name?: string;
  image?: string;
  status?: string;
  state?: string;
  ports?: string[];
  createdAt?: string;
  restartPolicy?: string;
};

export type IrixContainerStats = {
  cpuPercent?: number;
  memoryBytes?: number;
  memoryLimitBytes?: number;
  netRxBytes?: number;
  netTxBytes?: number;
};

export type IrixImage = {
  id?: string;
  tags?: string[];
  sizeBytes?: number;
  createdAt?: string;
};

export type IrixVolume = { name?: string; driver?: string; mountpoint?: string };
export type IrixNetwork = { name?: string; driver?: string; subnet?: string };

// ── FRP ─────────────────────────────────────────────────────────────────────
export type IrixFrpTunnel = {
  id?: string;
  name?: string;
  provider?: string;
  status?: string;
  config?: Record<string, unknown>;
};

export type IrixFrpStatus = {
  binary?: { present?: boolean; path?: string; version?: string };
  tunnels?: IrixFrpTunnel[];
};

// ── 运行时 ──────────────────────────────────────────────────────────────────
export type IrixJavaRuntime = {
  major?: number | string;
  vendor?: string;
  version?: string;
  available?: boolean;
  path?: string;
  [key: string]: unknown;
};

export type IrixJavaRuntimes = {
  default?: IrixJavaRuntime | null;
  all?: IrixJavaRuntime[];
};

// ── 集群 / 管理后端 / 保险库 ───────────────────────────────────────────────
export type IrixPeer = { id?: string; address?: string; available?: boolean };

export type IrixClusterStatus = {
  monitorNodeId?: string;
  role?: string;
  peers?: IrixPeer[];
  self?: IrixPeer;
};

export type IrixBackendOverview = {
  mode?: string;
  version?: string;
  backend?: Record<string, unknown>;
  host?: {
    hostname?: string;
    os?: string;
    arch?: string;
    go?: string;
    pid?: number;
    uptime?: number;
    cwd?: string;
  };
  discovery?: { enabled?: boolean; port?: number };
  daemons?: { total?: number; online?: number; instances?: number };
};

export type IrixBackendDaemon = {
  id?: string;
  name?: string;
  address?: string;
  online?: boolean;
  nodeVersion?: string;
  nodeName?: string;
  hostname?: string;
  /** 平台/系统版本/资源等节点概览摘要（来自 Daemon /api/overview 的 system 块） */
  platform?: string;
  platformName?: string;
  kernel?: string;
  osVersion?: string;
  uptime?: number;
  totalMemory?: number;
  freeMemory?: number;
  diskTotal?: number;
  diskUsed?: number;
  diskUsage?: number;
  netDownload?: number;
  netUpload?: number;
  tls?: boolean;
  instances?: number;
  running?: number;
  cpuUsage?: number;
  memUsage?: number;
  pairedAt?: number;
  lastSeenAt?: number;
  lastError?: string;
};

/** GET /api/backend/instances —— 各 Daemon 的实例聚合（实例字段同 IrixInstanceDetail，另带 daemonId/daemonName） */
export type IrixBackendInstances = {
  items: IrixInstanceDetail[];
  total: number;
  errors?: Array<{ daemonId?: string; daemonName?: string; error?: string }>;
};

/** GET /api/backend/daemons/{id}/trend 的 data */
export type IrixBackendDaemonTrend = {
  daemonId: string;
  name: string;
  trend: IrixHostMetrics;
};

export type IrixVaultStatus = {
  enabled?: boolean;
  initialized?: boolean;
  locked?: boolean;
  user?: string;
  [key: string]: unknown;
};

// ── Bastille ────────────────────────────────────────────────────────────────
export type IrixBastilleRelease = {
  name?: string;
  version?: string;
  sizeBytes?: number;
  createdAt?: string;
};

export type IrixJail = {
  name?: string;
  release?: string;
  status?: string;
  state?: string;
  ports?: string[] | string;
  createdAt?: string;
};

export type IrixJailFile = {
  name?: string;
  path?: string;
  isDir?: boolean;
  size?: number;
  mtime?: number | string;
};

export type IrixForward = {
  jail?: string;
  proto?: string;
  hostPort?: number;
  jailPort?: number;
};

/** GET /api/accounts（管理员） */
export type IrixAccountSummary = {
  username: string;
  isAdmin?: boolean;
  devicePolicy?: string;
  createdAt?: number;
  updatedAt?: number;
};

/** GET /api/accounts/catalog */
export type IrixPermEntry = { key: string; desc: string };
export type IrixPermGroup = { name: string; entries: IrixPermEntry[] };

/** 前端上报给管理后端的单条动作（POST /api/audit/actions，见 docs/audit-actions.md） */
export type IrixActionAuditResult = 'ok' | 'fail' | 'requested';

export type IrixActionAuditEntry = {
  /** 事件代码，如 instance.start / files.delete；≤128 字节 */
  action: string;
  /** 操作对象（实例名、文件名、账户名…） */
  target?: string;
  /** 操作内容/路径（命令文本、文件路径…） */
  content?: string;
  result?: IrixActionAuditResult;
  detail?: string;
  durationMs?: number;
  /** 来源页面路由 */
  page?: string;
  /** 事件时间（unix 毫秒）；缺失则用服务端接收时间 */
  time?: number;
  meta?: Record<string, unknown>;
};

/** GET /api/audit/actions 的记录（仅管理后端） */
export type IrixActionAuditRecord = {
  seq: number;
  id: string;
  time: number;
  receivedAt: number;
  username: string;
  isAdmin: boolean;
  ip: string;
  /** 事件代码 */
  action: string;
  /** 事件中文名（服务端按事件目录补齐） */
  event: string;
  /** 分类（认证/实例/文件/账户/系统/安全/配对/后端/运行时/保险库/网络/容器/Jail/其它） */
  category: string;
  /** 风险等级 low | medium | high（服务端按事件目录补齐，客户端无法伪造） */
  risk: 'low' | 'medium' | 'high' | string;
  target?: string;
  /** 操作内容/路径 */
  content?: string;
  detail?: string;
  result: IrixActionAuditResult;
  durationMs?: number;
  page?: string;
  meta?: Record<string, unknown>;
};

/** GET /api/audit/actions 的 data */
export type IrixActionAuditList = {
  enabled: boolean;
  items: IrixActionAuditRecord[];
  total: number;
  maxSeq: number;
  nextSeq: number;
  hasMore: boolean;
};

/** GET /api/audit/actions/catalog 的事件定义 */
export type IrixActionAuditEventDef = {
  code: string;
  event: string;
  category: string;
  risk: string;
};

/** GET /api/audit/actions/catalog 的 data */
export type IrixActionAuditCatalog = {
  events: IrixActionAuditEventDef[];
  categories: string[];
  risks: Array<{ value: string; label: string }>;
  results: Array<{ value: string; label: string }>;
};

/** 节点资源趋势的采样点（GET /api/host/metrics，仅 daemon 模式） */
export type IrixHostMetricSample = {
  t: number;
  cpu: number;
  mem: number;
  /** 聚合桶内原始样本数（原始采样时省略） */
  count?: number;
};

/** GET /api/host/metrics 的 data（docs/host-metrics.md） */
export type IrixHostMetrics = {
  intervalSeconds: number;
  minutes: number;
  stepSeconds: number;
  from: number;
  to: number;
  unit: 'percent' | string;
  samples: IrixHostMetricSample[];
  latest: IrixHostMetricSample | null;
  total: number;
};
