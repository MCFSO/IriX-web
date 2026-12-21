/**
 * mock IriX-Node 的扩展端点夹具：系统 / 实例扩展 / 文件 / 容器 / FRP / 运行时 / 集群 / Bastille。
 * 由 tools/mock-irix.mjs 调用，保持每个接口的响应形状与 Apifox 文档一致。
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const containers = [
  {
    id: 'c2f1a9b7d4e1',
    name: 'irix-mc-01',
    image: 'itzg/minecraft-server:latest',
    state: 'running',
    status: 'Up 3 hours',
    ports: ['25565:25565'],
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    restartPolicy: 'unless-stopped',
  },
  {
    id: 'a71b3c9d2e04',
    name: 'irix-web',
    image: 'nginx:alpine',
    state: 'exited',
    status: 'Exited (0) 2 days ago',
    ports: ['8080:80'],
    createdAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    restartPolicy: 'no',
  },
];

const images = [
  { id: 'sha256:1111aaaa', tags: ['itzg/minecraft-server:latest'], sizeBytes: 812_000_000, createdAt: new Date(Date.now() - 4 * 86400 * 1000).toISOString() },
  { id: 'sha256:2222bbbb', tags: ['nginx:alpine'], sizeBytes: 48_200_000, createdAt: new Date(Date.now() - 9 * 86400 * 1000).toISOString() },
  { id: 'sha256:3333cccc', tags: ['eclipse-temurin:21-jre'], sizeBytes: 302_000_000, createdAt: new Date(Date.now() - 20 * 86400 * 1000).toISOString() },
];

const volumes = [
  { name: 'mc-data', driver: 'local', mountpoint: '/var/lib/docker/volumes/mc-data/_data' },
  { name: 'web-html', driver: 'local', mountpoint: '/var/lib/docker/volumes/web-html/_data' },
];

const networks = [
  { name: 'bridge', driver: 'bridge', subnet: '172.17.0.0/16' },
  { name: 'irix-net', driver: 'bridge', subnet: '172.20.0.0/16' },
];

const jails = [
  { name: 'mc-jail', release: '14.1-RELEASE', status: 'running', state: 'up', ports: ['25565'], createdAt: '2026-01-12T08:20:00Z' },
  { name: 'db-jail', release: '13.2-RELEASE', status: 'stopped', state: 'down', ports: [], createdAt: '2026-02-02T11:05:00Z' },
];

const releases = [
  { name: '14.1-RELEASE', version: '14.1', sizeBytes: 512_000_000, createdAt: '2026-01-10T02:00:00Z' },
  { name: '13.2-RELEASE', version: '13.2', sizeBytes: 498_000_000, createdAt: '2025-11-20T02:00:00Z' },
];

const forwards = [
  { jail: 'mc-jail', proto: 'tcp', hostPort: 25565, jailPort: 25565 },
  { jail: 'db-jail', proto: 'tcp', hostPort: 5432, jailPort: 5432 },
];

const tunnels = [
  { id: 'tun-hk-01', name: 'MC 香港', provider: 'openfrp', status: 'running', config: { node: '香港-1', localPort: 25565 } },
  { id: 'tun-sg-02', name: '面板反代', provider: 'self', status: 'stopped', config: { toml: '[common]' } },
];

const blockedIPs = [
  { value: '203.0.113.24', until: 0, reason: '持续扫描 /api', source: '人工' },
  { value: '198.51.100.7', until: Date.now() + 3600_000, reason: '高频请求', source: '自动' },
];
const blockedUAs = [{ value: 'sqlmap/1.7', until: 0, reason: '攻击特征', source: '人工' }];

const backups = [
  { fileName: 'backup-2026-02-18-0300.tar.gz', size: 1_820_000_000, mtime: Date.now() - 7 * 3600 * 1000, path: '/backups/backup-2026-02-18-0300.tar.gz' },
  { fileName: 'backup-2026-02-17-0300.tar.gz', size: 1_790_000_000, mtime: Date.now() - 31 * 3600 * 1000, path: '/backups/backup-2026-02-17-0300.tar.gz' },
];

const plugins = [
  { type: 'mod', path: '/mods/fabric-api.jar', fileName: 'fabric-api.jar', size: 2_100_000, name: 'Fabric API', description: '核心前置库', version: '0.97.0', configDir: '/config' },
  { type: 'plugin', path: '/plugins/EssentialsX.jar', fileName: 'EssentialsX.jar', size: 1_400_000, name: 'EssentialsX', description: '基础指令集', version: '2.20.1' },
  { type: 'mod', path: '/mods/lithium.jar', fileName: 'lithium.jar', size: 640_000, name: 'Lithium', description: '性能优化', version: '0.12.1' },
];

const samples = Array.from({ length: 30 }, (_, index) => ({
  time: Date.now() - (29 - index) * 60_000,
  cpu: Number((8 + Math.sin(index / 3) * 4 + Math.random() * 3).toFixed(1)),
  memoryMb: 512 + Math.round(Math.cos(index / 5) * 40 + Math.random() * 20),
  downloadBps: 40_000 + Math.round(Math.random() * 20_000),
  uploadBps: 12_000 + Math.round(Math.random() * 8_000),
}));

const syncFiles = [
  { path: '/mirrors/irix-node-01', size: 0, mtime: '2026-02-18T08:00:00Z', sha256: '', type: 0 },
  { path: '/mirrors/irix-node-01/snapshot.tar.gz', size: 820_000_000, mtime: '2026-02-18T08:00:00Z', sha256: 'd1e2f3', type: 1 },
  { path: '/mirrors/irix-node-02', size: 0, mtime: '2026-02-18T07:40:00Z', sha256: '', type: 0 },
];

const daemons = [
  { id: 'daemon-hk-01', name: '香港主节点', address: '10.0.0.12:24444', online: true, nodeVersion: '4.9.2', nodeName: 'irix-node-01', hostname: 'irix-node-01', tls: 'auto', instances: 3, running: 1, cpuUsage: 23.6, memUsage: 61.2, pairedAt: Date.now() - 86400_000, lastSeenAt: Date.now() - 5000 },
  { id: 'daemon-sg-02', name: '新加坡备用', address: '10.0.0.28:24444', online: false, nodeVersion: '4.9.0', nodeName: 'irix-node-02', hostname: 'irix-node-02', tls: 'off', instances: 1, running: 0, cpuUsage: 0, memUsage: 0, pairedAt: Date.now() - 6 * 86400_000, lastSeenAt: Date.now() - 3 * 3600_000, lastError: 'dial tcp: connection refused' },
];

const javaRuntimes = {
  default: { version: '21', available: true, path: '/usr/lib/jvm/jdk-21/bin/java' },
  all: [
    { version: '21', available: true, path: '/usr/lib/jvm/jdk-21/bin/java' },
    { version: '17', available: true, path: '/usr/lib/jvm/jdk-17/bin/java' },
    { version: '8', available: false, path: '' },
  ],
};

const timeServers = [
  { name: 'roughtime.cloudflare.com', address: '162.159.200.1:2002', protocol: 'roughtime', offsetMillis: 1.42, radiusMillis: 2.1, rttMillis: 18.4, successes: 128, failures: 0 },
  { name: 'roughtime.se', address: '185.197.194.2:2002', protocol: 'roughtime', offsetMillis: -3.18, radiusMillis: 4.4, rttMillis: 61.2, successes: 120, failures: 2 },
  { name: 'time.google.com', address: '216.239.35.0:2002', protocol: 'roughtime', offsetMillis: 0.87, radiusMillis: 1.9, rttMillis: 32.7, successes: 117, failures: 1 },
];

const timeStatus = {
  enabled: true,
  quality: 'synced',
  trustworthy: true,
  now: new Date().toISOString(),
  unixMilli: Date.now(),
  lastSync: new Date(Date.now() - 42_000).toISOString(),
  syncAgeSeconds: 42,
  offsetMillis: 0.87,
  uncertaintyMillis: 1.94,
  ratePpm: -2.4,
  steps: 3,
  slews: 128,
  pendingSlewMillis: 0,
  holdoverSeconds: 0,
  intervalSeconds: 300,
  nextSyncInSeconds: 258,
  totalRounds: 130,
  totalSuccess: 128,
  consecutiveFailures: 0,
  servers: timeServers,
};

const auditLog = [
  '2026-02-18T09:20:11+08:00 INFO  login ok user=admin ip=10.0.0.5',
  '2026-02-18T09:20:14+08:00 INFO  GET /api/overview 200 12ms',
  '2026-02-18T09:21:02+08:00 INFO  instance start uuid=7f3c1a52-1001 user=admin',
  '2026-02-18T09:21:05+08:00 WARN  api key masked: ****4f2a',
  '2026-02-18T09:22:30+08:00 INFO  container create name=irix-mc-01 image=itzg/minecraft-server',
].join('\n');

const trashItems = [
  { id: 'tr-01', name: 'old-server.log', originalPath: '/logs/old-server.log', trashPath: '/.trash/tr-01', size: 2_400_000, deletedAt: Date.now() - 3600_000 },
  { id: 'tr-02', name: 'config.bak', originalPath: '/config.bak', trashPath: '/.trash/tr-02', size: 18_000, deletedAt: Date.now() - 86400_000 },
];

let buildCalls = 0;
let javaCalls = 0;

function ok(data) {
  return { status: 200, data, time: Date.now() };
}

async function readJson(req) {
  if (req.method === 'GET' || req.method === 'DELETE') return {};
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

/**
 * @returns {Promise<{status:number, data:unknown, time:number} | null>} null 表示未命中，交给调用方兜底
 */
export async function handleExtras({ req, path, query }) {
  const body = await readJson(req);
  const method = req.method ?? 'GET';

  // ── 系统 ────────────────────────────────────────────────────────────────
  if (path === '/api/load') {
    return ok({ state: 'steady', since: Date.now() - 7200_000, gomaxprocs: 8, gcPercent: 100, cpuBusy: 0.23, goroutines: 412, heapAlloc: 128_000_000, numCPU: 8 });
  }
  if (path === '/api/time') return ok(timeStatus);
  if (path === '/api/time/sync') {
    await sleep(300);
    return ok({ ...timeStatus, lastSync: new Date().toISOString(), syncAgeSeconds: 0 });
  }
  if (path === '/api/audit/log') return ok(auditLog);
  if (path === '/api/defense/status') {
    return ok({
      stats: { requests: 184_320, rejected: 421, rateLimited: 388, headerViolations: 12, bannedHits: 21, autoIPBans: 4, autoUABans: 2, globalShed: 0, inFlight: 2, trackedIPs: 128, trackedUserAgents: 64 },
      blockedUserAgents: blockedUAs,
      blockedIPs,
      topUserAgents: [{ ua: 'Mozilla/5.0', hits: 120_000 }],
      headerRules: ['host'],
      recentEvents: ['blocked 203.0.113.24'],
    });
  }
  if (path === '/api/defense/ban' && method === 'POST') {
    const minutes = Number(body.minutes ?? 0);
    return ok({ type: body.type ?? 'ip', value: body.value ?? '', minutes, permanent: minutes === 0, until: minutes === 0 ? 0 : Date.now() + minutes * 60_000, reason: body.reason ?? '', source: '人工' });
  }
  if (path === '/api/defense/ban' && method === 'DELETE') {
    return ok({ removed: true, type: query.type ?? 'ip', value: query.value ?? '' });
  }
  if (path === '/api/pair/status') {
    return ok({
      enabled: true,
      discovery: true,
      discoveryPort: 12347,
      address: '10.0.0.12:24444',
      requirePairToken: false,
      codeTTLSeconds: 300,
      code: { valid: false, uses: 0, maxUses: 1 },
      backends: [{ id: 'backend-01', name: 'IriX 管理后端', version: '4.9.2', pairedAt: Date.now() - 3 * 86400_000, lastSeenAt: Date.now() - 12_000, lastIp: '10.0.0.5' }],
      accountAuthRequired: true,
    });
  }
  if (path === '/api/pair/code') {
    return ok({ code: 'K7M2P-QR4TV', expiresAt: Date.now() + 300_000, maxUses: Number(query.maxUses ?? 1), address: '10.0.0.12:24444', message: '仅此一次返回' });
  }
  if (path === '/api/pair/verify') {
    return ok({ proto: 'irix-daemon', ver: 1, id: 'node-01', name: 'irix-node-01', hostname: 'irix-node-01', os: 'linux', nodeVersion: '4.9.2', address: '10.0.0.12', port: 24444, tls: 'auto', pairing: true, requiresPairToken: false, discoveryPort: 12347, paired: true, accountAuthRequired: true });
  }
  if (path === '/api/pair/backends' && method === 'DELETE') {
    return ok({ revoked: true, backendId: query.backendId ?? '' });
  }
  if (path === '/api/mode/switch') {
    return ok({ mode: body.mode ?? 'daemon', restartRequired: true, message: '已写入 mode.json，重启进程后生效' });
  }

  // ── 实例扩展 ────────────────────────────────────────────────────────────
  if (path === '/api/instance/logs' && method === 'GET') {
    return ok([
      '2026-02-18 09:21:03 [Server thread/INFO]: Starting server',
      '2026-02-18 09:21:06 [Server thread/INFO]: Preparing level "world"',
      '2026-02-18 09:21:09 [Server thread/INFO]: Done (3.214s)! For help, type "help"',
      '2026-02-18 09:25:41 [Server thread/INFO]: <Steve> 服务器好流畅',
    ].join('\n'));
  }
  if (path === '/api/instance/logs' && method === 'DELETE') return ok(true);
  if (path === '/api/instance/logs/query') {
    const keyword = String(query.keyword ?? '').toLowerCase();
    const lines = ['[INFO]: Done (3.214s)! For help, type "help"', '[INFO]: <Steve> 服务器好流畅'];
    return ok({ items: keyword ? lines.filter((line) => line.toLowerCase().includes(keyword)) : lines, total: lines.length });
  }
  if (path === '/api/instance/stats') {
    return ok({ pid: 12873, cpuPercent: 12.4, memoryMb: 1740, networkDownloadBps: 52_000, networkUploadBps: 18_400, uptimeSec: 11_520, players: 8, maxPlayers: 20, tps: 19.8 });
  }
  if (path === '/api/instance/metrics') return ok({ samples });
  if (path === '/api/instance/plugins') return ok({ items: plugins });
  if (path === '/api/instance/backups' && method === 'GET') return ok({ items: backups });
  if (path === '/api/instance/backups' && method === 'DELETE') return ok(true);
  if (path === '/api/instance/backups/download') {
    return ok({ password: 'tr7k2m', addr: 'https://file.example.com' });
  }
  if (path === '/api/instance/snapshot') return ok({ jobId: 'snap-job-01' });
  if (path === '/api/instance/restore') return ok({ jobId: 'restore-job-01' });
  if (path === '/api/instance/snapshot-progress') {
    return ok({ status: 'done', percent: 1, message: '快照已写入备份区', archivePath: '/backups/backup-2026-02-18-0930.tar.gz' });
  }
  if (path === '/api/instance/download-core') return ok({ jobId: 'core-job-01' });
  if (path === '/api/instance/download-core-progress') {
    return ok({ status: 'done', percent: 1, message: '下载完成', path: '/srv/irix/survival/server.jar' });
  }
  if (path === '/api/instance/sync/list') {
    return ok({ items: [{ path: '/server.jar', size: 48_112_233, mtime: '2026-02-18T08:00:00Z', sha256: 'a1b2c3', type: 1 }], total: 1, root: '/' });
  }

  // ── 文件 / 回收站 ───────────────────────────────────────────────────────
  if (path === '/api/files' && method === 'PUT') {
    if (body.text !== undefined) return ok(true);
    return ok('server-port=25565\nmotd=IriX Mock Server\nmax-players=20\n');
  }
  if (path === '/api/files' && method === 'DELETE') return ok(true);
  if (path === '/api/files/move' || path === '/api/files/copy' || path === '/api/files/compress') return ok(true);
  if (path === '/api/files/mkdir' || path === '/api/files/touch') return ok(true);
  if (path === '/api/files/download') return ok({ password: 'dl9x2f', addr: 'https://file.example.com' });
  if (path === '/api/files/upload') return ok({ password: 'up4k7m', addr: 'https://file.example.com', upload_dir: query.upload_dir ?? '/' });
  if (path === '/api/files/trash' && method === 'POST') return ok(true);
  if (path === '/api/files/trash/list') return ok({ items: trashItems });
  if (path === '/api/files/trash/restore') return ok({ 'tr-01': '/logs/old-server.log' });
  if (path === '/api/files/trash/empty') return ok(true);

  // ── 容器 ────────────────────────────────────────────────────────────────
  if (path === '/api/container/info') {
    return ok({ runtime: 'docker', platform: 'linux/amd64', version: '27.3.1', available: true });
  }
  if (path === '/api/container/ps') return ok(containers);
  if (path === '/api/container/create') return ok({ id: 'new-' + Date.now().toString(36), name: body.name ?? 'container' });
  if (/^\/api\/container\/[^/]+\/(start|stop|restart|kill)$/.test(path)) return ok(true);
  if (path === '/api/container/archive') return ok({ path: '/srv/irix/archive-20260218.zip' });
  if (path === '/api/container/archive/upload') return ok({ path: '/srv/irix/uploaded.zip' });
  if (path === '/api/container/archive/restore') return ok(true);
  if (path === '/api/container/archive' && method === 'GET') return ok(true);
  if (/^\/api\/container\/[^/]+\/logs$/.test(path)) {
    return ok(['2026-02-18T09:20:01Z [INIT] container started', '2026-02-18T09:20:04Z mc: Preparing level', '2026-02-18T09:20:07Z mc: Done (3.2s)!'].join('\n'));
  }
  if (/^\/api\/container\/[^/]+\/exec$/.test(path)) {
    return ok(`$ ${body.command ?? ''}\ntotal 8\ndrwxr-xr-x 3 root root 4096 Feb 18 09:20 data`);
  }
  if (/^\/api\/container\/[^/]+\/stats$/.test(path)) {
    return ok({ cpuPercent: 12.4, memoryBytes: 1_824_000_000, memoryLimitBytes: 4_294_967_296, netRxBytes: 8_120_000, netTxBytes: 3_400_000 });
  }
  if (/^\/api\/container\/[^/]+\/clone$/.test(path)) return ok({ id: 'clone-' + Date.now().toString(36), name: body.name ?? 'clone', image: 'irix/clone:tmp' });
  if (/^\/api\/container\/[^/]+\/export$/.test(path)) {
    return ok({ password: 'ex3k9p', addr: 'https://file.example.com', fileName: '.exports/container.tar' });
  }
  if (/^\/api\/container\/[^/]+\/limits$/.test(path)) return ok(true);
  if (path.startsWith('/api/container/') && method === 'DELETE') return ok(true);

  if (path === '/api/image/list') return ok(images);
  if (path === '/api/image/pull') return ok(true);
  if (path === '/api/image/build') return ok({ jobId: 'build-job-01' });
  if (path === '/api/image/build-progress') {
    buildCalls += 1;
    if (buildCalls < 2) return ok({ status: 'building', log: ['Step 1/3 : FROM eclipse-temurin:21-jre', 'Step 2/3 : COPY . /app'] });
    return ok({ status: 'done', log: ['Step 3/3 : CMD java -jar app.jar', 'Successfully built'], image: 'irix/mc:1.0.0' });
  }
  if (path === '/api/image/import') return ok(true);
  if (path.startsWith('/api/image/') && method === 'DELETE') return ok(true);

  if (path === '/api/volume/list') return ok(volumes);
  if (path.startsWith('/api/volume/') && method === 'DELETE') return ok(true);
  if (path === '/api/network/list') return ok(networks);

  // ── FRP ─────────────────────────────────────────────────────────────────
  if (path === '/api/frp/status') {
    return ok({ binary: { present: true, path: '/opt/irix/frpc', version: '0.58.1' }, tunnels });
  }
  if (path === '/api/frp/tunnels' && method === 'POST') return ok({ tunnelId: 'tun-' + Date.now().toString(36) });
  if (/^\/api\/frp\/tunnels\/[^/]+\/(start|stop)$/.test(path)) {
    return ok({ tunnelId: path.split('/')[4] });
  }
  if (/^\/api\/frp\/tunnels\/[^/]+\/logs$/.test(path)) {
    return ok(['[frpc] start frpc', '[frpc] login to server success', '[frpc] tunnel started'].join('\n'));
  }
  if (path.startsWith('/api/frp/tunnels/') && method === 'DELETE') return ok(true);
  if (path === '/api/frp/binary') return ok({ path: '/opt/irix/frpc', version: '0.58.1' });

  // ── 运行时 ──────────────────────────────────────────────────────────────
  if (path === '/api/runtime/java' && method === 'GET') return ok(javaRuntimes);
  if (path === '/api/runtime/java' && method === 'DELETE') return ok(true);
  if (path === '/api/runtime/java/install') return ok({ jobId: 'jdk-job-01' });
  if (path === '/api/runtime/java/install-progress') {
    javaCalls += 1;
    if (javaCalls < 2) return ok({ status: 'downloading', percent: 0.42, message: '下载 JDK 21 归档' });
    return ok({ status: 'done', percent: 1, message: '安装完成' });
  }

  // ── 集群 / 管理后端 / 保险库 ───────────────────────────────────────────
  if (path === '/api/cluster/status') {
    return ok({ monitorNodeId: 'node-01', role: 'monitor', self: { id: 'node-01', address: '10.0.0.12:24444', available: true }, peers: [{ id: 'node-02', address: '10.0.0.28:24444', available: true }] });
  }
  if (path === '/api/cluster/peers') return ok([{ id: 'node-02', address: '10.0.0.28:24444', available: true }]);
  if (path === '/api/cluster/files/list') return ok({ items: syncFiles, total: syncFiles.length, absolutePath: '/mirrors' });
  if (path === '/api/backend/overview') {
    return ok({ mode: 'backend', version: '4.9.2', backend: { id: 'backend-01', name: 'IriX 管理后端' }, host: { hostname: 'irix-backend', os: 'linux', arch: 'amd64', go: 'go1.23', pid: 8842, uptime: 172_800, cwd: '/opt/irix' }, discovery: { enabled: true, port: 12347 }, daemons: { total: daemons.length, online: daemons.filter((item) => item.online).length, instances: 4 } });
  }
  if (path === '/api/backend/daemons') return ok({ items: daemons, total: daemons.length });
  if (path === '/api/vault/status') return ok({ enabled: false, initialized: false, locked: false });
  if (path === '/api/vault/lock') return ok({ locked: true });

  // ── Bastille ────────────────────────────────────────────────────────────
  if (path === '/api/bastille/releases') return ok(releases);
  if (path === '/api/bastille/jails' && method === 'GET') return ok(jails);
  if (path === '/api/bastille/jails/create') return ok({ name: body.name ?? 'jail', warnings: [] });
  if (/^\/api\/bastille\/jails\/[^/]+\/(start|stop|restart|destroy)$/.test(path)) return ok(true);
  if (/^\/api\/bastille\/jails\/[^/]+\/console$/.test(path)) {
    return ok(['[bastille] jail booted', '[rc] Starting sshd.', '[rc] Starting nginx.', 'login: root'].join('\n'));
  }
  if (/^\/api\/bastille\/jails\/[^/]+\/cmd$/.test(path)) {
    return ok(`$ ${body.command ?? ''}\nFreeBSD irix-node 14.1-RELEASE amd64`);
  }
  if (/^\/api\/bastille\/jails\/[^/]+\/files$/.test(path) && method === 'GET') {
    const target = String(query.path ?? '/');
    if (target === '/' || target === '') {
      return ok({ items: [{ name: 'etc', path: '/etc', isDir: true, size: 0, mtime: 1_739_400_000 }, { name: 'usr', path: '/usr', isDir: true, size: 0, mtime: 1_739_400_000 }, { name: '.cshrc', path: '/.cshrc', isDir: false, size: 1_204, mtime: 1_739_000_000 }], page: 1, pageSize: 100, total: 3, absolutePath: `/jails/mc-jail${target}` });
    }
    return ok({ items: [], page: 1, pageSize: 100, total: 0, absolutePath: `/jails/mc-jail${target}` });
  }
  if (/^\/api\/bastille\/jails\/[^/]+\/files\/content$/.test(path)) {
    if (method === 'PUT') return ok(true);
    return ok('# mock jail file\n');
  }
  if (/^\/api\/bastille\/jails\/[^/]+\/files\/(mkdir|touch)$/.test(path)) return ok(true);
  if (/^\/api\/bastille\/jails\/[^/]+\/files$/.test(path) && method === 'DELETE') return ok(true);
  if (path === '/api/bastille/rdr' && method === 'GET') return ok(forwards);
  if (path === '/api/bastille/rdr' && (method === 'POST' || method === 'DELETE')) return ok(true);

  return null;
}
