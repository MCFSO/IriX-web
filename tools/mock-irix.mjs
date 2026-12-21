#!/usr/bin/env node
/**
 * 本地 mock IriX-Node —— 完全按照 Apifox 文档的响应形状实现，
 * 用于在没有真实节点时跑通登录 / 概览 / 实例 / 日志 / 文件链路。
 *
 *   node tools/mock-irix.mjs           # 监听 127.0.0.1:23333
 *   PORT=23334 node tools/mock-irix.mjs
 *
 * 默认账号：admin / admin123
 */
import { createServer } from 'node:http';
import { handleExtras } from './mock-extras.mjs';

const PORT = Number(process.env.PORT ?? 23333);
const ADMIN = { username: 'admin', password: 'admin123' };
const TOKEN = 'mock-session-token';

const now = () => Date.now();
const ok = (data) => ({ status: 200, data, time: now() });
const err = (message, status = 400) => ({ status, data: message, time: now() });

const instances = [
  {
    instanceUuid: '7f3c1a52-1001-4a3e-9d21-aaaaaaaa0001',
    daemonId: 'daemon-hk-01',
    started: true,
    status: 3,
    space: 2_412_345_678,
    config: {
      nickname: '生存服 · 主世界',
      type: 'minecraft-java',
      startCommand: 'java -Xmx4G -Xms2G -jar server.jar nogui',
      cwd: '/srv/irix/survival',
      ie: 'utf-8',
      oe: 'utf-8',
      createDatetime: 1735600000000,
      lastDatetime: 1740000000000,
    },
    info: { currentPlayers: 8, maxPlayers: 20, version: '1.21.4' },
    processInfo: { cpu: 12.4, memory: 1_824_000_000, pid: 12873 },
  },
  {
    instanceUuid: '7f3c1a52-1002-4a3e-9d21-aaaaaaaa0002',
    daemonId: 'daemon-hk-01',
    started: false,
    status: 0,
    space: 431_204_112,
    config: {
      nickname: '创造服',
      type: 'minecraft-java',
      startCommand: 'java -Xmx2G -jar server.jar nogui',
      cwd: '/srv/irix/creative',
      ie: 'utf-8',
      oe: 'utf-8',
      createDatetime: 1738200000000,
      lastDatetime: 1739800000000,
    },
    info: { currentPlayers: 0, maxPlayers: 10, version: '1.21.4' },
    processInfo: {},
  },
  {
    instanceUuid: '7f3c1a52-1003-4a3e-9d21-aaaaaaaa0003',
    daemonId: 'daemon-sg-02',
    started: false,
    status: 1,
    space: 8_120_554_003,
    config: {
      nickname: '整合包 · ATM10',
      type: 'minecraft-forge',
      startCommand: 'java -Xmx8G @libraries/net/minecraftforge/forge/... nogui',
      cwd: '/srv/irix/atm10',
      ie: 'utf-8',
      oe: 'utf-8',
      createDatetime: 1732000000000,
      lastDatetime: 1739400000000,
    },
    info: { currentPlayers: 2, maxPlayers: 8, version: '1.20.1' },
    processInfo: { cpu: 41.2, memory: 6_120_000_000, pid: 20411 },
  },
];

const logs = new Map(
  instances.map((item) => [
    item.instanceUuid,
    [
      `[${new Date().toISOString()}] [Server thread/INFO]: Starting IriX mock instance ${item.config.nickname}`,
      '[Server thread/INFO]: Loading properties',
      '[Server thread/INFO]: Default game type: SURVIVAL',
      '[Server thread/INFO]: Preparing level "world"',
      '[Server thread/INFO]: Done (3.214s)! For help, type "help"',
      '[Server thread/INFO]: Player Steve joined the game',
      '[Server thread/INFO]: <Steve> 服务器好流畅',
    ].join('\n'),
  ]),
);

const rootFiles = [
  { name: 'world', type: 0, size: 0, mode: 'drwxr-xr-x', mtime: 1_739_400_000 },
  { name: 'logs', type: 0, size: 0, mode: 'drwxr-xr-x', mtime: 1_739_400_000 },
  { name: 'mods', type: 0, size: 0, mode: 'drwxr-xr-x', mtime: 1_739_300_000 },
  { name: 'server.jar', type: 1, size: 48_112_233, mode: '-rw-r--r--', mtime: 1_739_000_000 },
  { name: 'server.properties', type: 1, size: 1_204, mode: '-rw-r--r--', mtime: 1_739_390_000 },
  { name: 'eula.txt', type: 1, size: 158, mode: '-rw-r--r--', mtime: 1_739_000_000 },
];

const worldFiles = [
  { name: 'region', type: 0, size: 0, mode: 'drwxr-xr-x', mtime: 1_739_380_000 },
  { name: 'level.dat', type: 1, size: 12_288, mode: '-rw-r--r--', mtime: 1_739_380_000 },
  { name: 'session.lock', type: 1, size: 38, mode: '-rw-r--r--', mtime: 1_739_380_000 },
];

function filesFor(target) {
  const normalized = (target || '/').replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '') {
    return { items: rootFiles, absolutePath: '/srv/irix/survival' };
  }
  if (normalized === '/world') {
    return { items: worldFiles, absolutePath: '/srv/irix/survival/world' };
  }
  return { items: [], absolutePath: `/srv/irix/survival${normalized}` };
}

function authorized(headers) {
  const auth = headers.authorization ?? '';
  return auth === `Bearer ${TOKEN}`;
}

function json(res, payload, status = 200) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;
  const query = Object.fromEntries(url.searchParams.entries());

  if (path === '/api/mode') {
    json(
      res,
      ok({
        mode: 'daemon',
        version: '4.9.2',
        hostname: 'irix-node-01',
        time: now(),
        pairing: true,
        pairingRequired: false,
      }),
    );
    return;
  }

  if (path === '/api/auth/login' && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = {};
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      json(res, err('请求体不是合法 JSON', 400), 400);
      return;
    }
    if (body.username === ADMIN.username && body.password === ADMIN.password) {
      json(
        res,
        ok({
          token: TOKEN,
          username: ADMIN.username,
          isAdmin: true,
          mustChangePassword: false,
          expiresAt: now() + 12 * 3600 * 1000,
        }),
      );
      return;
    }
    json(res, err('用户名或密码错误', 401), 401);
    return;
  }

  if (path === '/api/auth/logout' && req.method === 'POST') {
    json(res, ok(true));
    return;
  }

  if (!authorized(req.headers)) {
    json(res, err('未登录或会话已过期', 401), 401);
    return;
  }

  if (path === '/api/accounts/me') {
    json(res, ok({ username: ADMIN.username, isAdmin: true, permissions: { instance: true } }));
    return;
  }

  if (path === '/api/overview') {
    const cpu = Array.from({ length: 40 }, (_, index) => 18 + Math.round(Math.sin(index / 3) * 9 + Math.random() * 6));
    const mem = Array.from({ length: 40 }, (_, index) => 56 + Math.round(Math.cos(index / 4) * 5 + Math.random() * 3));
    json(
      res,
      ok({
        version: '4.9.2',
        protocol: 'v1',
        process: { cpu: 3.2, memory: 428_465_152, pid: 12873, cwd: '/opt/irix' },
        record: { logined: 42, illegalAccess: 3, banips: 1, loginFailed: 2 },
        system: {
          hostname: 'irix-node-01',
          type: 'Linux',
          platform: 'linux',
          release: '6.8.0-45-generic',
          arch: 'x64',
          uptime: 864_320,
          loadavg: [0.42, 0.38, 0.31],
          cpu: 23.6,
          mem: 61.2,
          totalmem: 33_554_432_000,
          freemem: 13_020_000_000,
        },
        charts: { system: { cpu, mem }, request: { total: [3, 5, 8, 12, 9, 7], average: 7 } },
        remote: [
          { uuid: 'daemon-hk-01', ip: '10.0.0.12', port: 24444, available: true, remarks: '香港 · 主节点' },
          { uuid: 'daemon-sg-02', ip: '10.0.0.28', port: 24444, available: true, remarks: '新加坡 · 备用' },
          { uuid: 'daemon-old', ip: '10.0.0.99', port: 24444, available: false, remarks: '已下线' },
        ],
      }),
    );
    return;
  }

  if (path === '/api/service/remote_service_instances') {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.max(1, Number(query.page_size) || 100);
    const keyword = (query.instance_name ?? '').trim();
    const filtered = instances.filter((item) =>
      keyword ? item.config.nickname.includes(keyword) : true,
    );
    const start = (page - 1) * pageSize;
    json(
      res,
      ok({
        maxPage: Math.max(1, Math.ceil(filtered.length / pageSize)),
        pageSize,
        page,
        total: filtered.length,
        data: filtered.slice(start, start + pageSize),
      }),
    );
    return;
  }

  if (path === '/api/instance') {
    const instance = instances.find((item) => item.instanceUuid === query.uuid);
    if (!instance) {
      json(res, err('实例不存在', 400), 400);
      return;
    }
    json(res, ok(instance));
    return;
  }

  if (path.startsWith('/api/protected_instance/')) {
    const action = path.split('/').pop();
    const instance = instances.find((item) => item.instanceUuid === query.uuid);
    if (!instance) {
      json(res, err('实例不存在', 400), 400);
      return;
    }
    if (action === 'outputlog') {
      json(res, ok(logs.get(instance.instanceUuid) ?? ''));
      return;
    }
    if (action === 'command') {
      if (!instance.started) {
        json(res, err('实例未在运行', 400), 400);
        return;
      }
      const text = query.command ?? '';
      logs.set(
        instance.instanceUuid,
        `${logs.get(instance.instanceUuid) ?? ''}\n[Console] ${text}`,
      );
      json(res, ok({ instanceUuid: instance.instanceUuid }));
      return;
    }
    if (action === 'open') {
      instance.started = true;
      instance.status = 1;
      json(res, ok({ instanceUuid: instance.instanceUuid }));
      return;
    }
    if (action === 'stop') {
      instance.started = false;
      instance.status = 0;
      json(res, ok({ instanceUuid: instance.instanceUuid }));
      return;
    }
    if (action === 'restart') {
      instance.started = true;
      instance.status = 1;
      json(res, ok({ instanceUuid: instance.instanceUuid }));
      return;
    }
    if (action === 'kill') {
      instance.started = false;
      instance.status = 0;
      json(res, ok({ instanceUuid: instance.instanceUuid }));
      return;
    }
    json(res, err(`未实现的实例动作：${action}`, 404), 404);
    return;
  }

  if (path === '/api/files/list') {
    const { items, absolutePath } = filesFor(query.target ?? '/');
    json(
      res,
      ok({
        items: items.map((item) => ({
          ...item,
          time: new Date(item.mtime * 1000).toISOString(),
          sha256: item.type === 1 ? 'e3b0c44298fc1c149afbf4c8996fb924' : '',
        })),
        page: Number(query.page) || 1,
        pageSize: Number(query.page_size) || 100,
        total: items.length,
        absolutePath,
      }),
    );
    return;
  }

  const extras = await handleExtras({ req, path, query });
  if (extras) {
    json(res, extras, extras.status);
    return;
  }

  json(res, err(`mock 未实现：${req.method} ${path}`, 404), 404);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-irix] listening on http://127.0.0.1:${PORT}`);
  console.log(`[mock-irix] 账号 ${ADMIN.username} / ${ADMIN.password}`);
});
