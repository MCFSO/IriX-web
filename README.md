# IriX Console

**Next.js 16（App Router）+ React 19 + Ant Design 6 + TypeScript** 写的 IriX-Node 控制台。

按 [IriX-Node Apifox 文档](https://r1huwivczo.apifox.cn/llms.txt) 实现，浏览器只跟本站的 BFF 通信，
令牌不进浏览器脚本、后端不用开 CORS，可直接部署到 **Cloudflare Workers**。

```
浏览器  ──►  /api/irix/*（白名单 BFF，注入 Authorization: Bearer）  ──►  IriX-Node
```

**鉴权只有一种方式：账号登录。** 未登录访问任何页面都会被 307 到 `/login?next=...`，登录后回跳原页。

## 一、接入自己的节点：只填一个地址

### 方式 A：改配置文件

```ts
// irix.config.ts
const config: IrixConfig = {
  apiBaseUrl: 'https://irix.example.com', // 你的 IriX-Node 地址
  timeoutMs: 10000,                       // 可省略
};
```

### 方式 B：环境变量（优先级更高，Workers / 容器推荐）

| 变量 | 作用 | 默认 |
| --- | --- | --- |
| `IRIX_API_BASE_URL` | 节点地址，可省略 `http://` | 空（= 未配置） |
| `IRIX_TIMEOUT_MS` | 请求超时（毫秒） | `10000` |
| `IRIX_COOKIE_SECURE` | 设为 `1` 时 Cookie 带 `Secure`（HTTPS 部署） | 关闭（兼容内网 HTTP） |
| `IRIX_CONSOLE_WS` | 实时控制台 WebSocket 开关，`0` 表示关闭并回退轮询 | 开启 |
| `IRIX_WS_BASE_URL` | 浏览器直连的 WS 基地址（默认由 `IRIX_API_BASE_URL` 推导） | 同 API 地址 |

解析顺序：**运行时环境变量 → `irix.config.ts` → 空**。每次请求重新读取，Workers 上改 var/secret 不用改代码。

## 二、本地跑起来

```bash
npm install
npm run mock            # 本地 mock 节点 http://127.0.0.1:23333（admin / admin123）
npm run dev             # 另开终端，http://localhost:3000
```

```powershell
# PowerShell：指向 mock 或你自己的节点
$env:IRIX_API_BASE_URL='http://127.0.0.1:23333'; npm run dev
```

## 三、功能模块

| 页面 | 覆盖端点 | 能力 |
| --- | --- | --- |
| `/login` | `POST /api/auth/login` | 账号登录，令牌写入 httpOnly Cookie，支持 `?next=` 回跳 |
| `/` 概览 | `/api/mode`、`/api/overview`、`/api/service/remote_service_instances` | 模式/版本/主机名、CPU 与内存走势、远程节点、进程与访问统计 |
| `/instances` | `/api/service/remote_service_instances` | 昵称搜索、分页、状态、玩家数、目录占用、行内启停 |
| `/instances/[uuid]` | 实例 8 个端点 | 控制台输出、历史日志（关键词查询/清空）、监控指标（采样曲线）、文件管理、插件元数据、备份与快照、原始配置 |
| 实例操作 | `/api/protected_instance/*` | 启动、停止、重启、强制终止、发送命令 |
| 文件 | `/api/files/*` | 列目录、读写文件、新建目录/文件、删除、移动、复制、压缩/解压、下载/上传票据、回收站（列表/恢复/清空） |
| `/containers` | 容器 / 镜像 / 卷 / 网络 共 22 个端点 | 容器增删启停重启强杀、日志、`exec`、资源统计、克隆、导出、资源限制；镜像拉取/构建（进度轮询）/导入/删除；数据卷与网络；节点归档创建/上传/恢复 |
| `/jails` | Bastille 18 个端点 | jail 列表/创建/启停重启/销毁、控制台、`cmd` 执行、jail 内文件浏览与读取、端口转发增删、已 bootstrap 发行版 |
| `/frp` | FRP 7 个端点 | frpc 状态与二进制上传、隧道创建（OpenFRP / SakuraFrp / 自建 TOML）、启停、删除、日志 |
| `/system` | 系统 14 个端点 | 运行模式查看/切换、时间系统（Roughtime 质量/偏差/服务器明细/立即同步）、负载调谐、审计日志、DDoS 防御（统计/封禁/解封）、Java 运行时（安装进度/卸载）、配对与发现（轮换配对码/撤销后端/可配对性探测） |
| `/cluster` | 集群 / 管理后端 / 保险库 7 个端点 | 集群角色与对等节点、同步区文件树、已登记 Daemon 聚合视图、保险库状态与锁定 |
| `/accounts` | `GET/POST/DELETE /api/accounts`、`/api/accounts/catalog`、`/api/accounts/password`、`/api/accounts/permissions` | 账户列表、新建/删除、重置密码、端点级权限开关（整组/单条） |
| `/settings` | `accounts/me`、`/api/mode` | 连接来源、探测延迟、登录会话、按分组列出的全部已登记端点 |

- 登录闸门在页面级实现（`requireSession()`），只读 Cookie 不请求后端。
- 实例的 `daemonId` 来自实例自身数据，配置里不需要填；详情页也支持 `?daemonId=` 覆盖。
- **端点登记制**：`lib/irix/endpoints.ts` 里登记了 ~110 个「方法 + 路径」组合（含 `{id}` 路径参数），
  BFF 只放行登记过的组合，不做任意转发；支持 GET/POST/PUT/DELETE 与 multipart 透传。

## 四、部署到 Cloudflare Workers

```bash
npx wrangler login          # 首次
npm run preview             # 本地 workerd 预览（读 .dev.vars）
npm run deploy              # 构建并发布
```

```bash
npx wrangler secret put IRIX_API_BASE_URL   # 例如 https://irix.example.com
npx wrangler secret put IRIX_COOKIE_SECURE  # 建议填 1
```

- `wrangler.jsonc` — Worker 名称、`main: .open-next/worker.js`、静态资源绑定、`vars`
- `open-next.config.ts` — OpenNext 适配配置
- `.dev.vars.example` — 本地预览变量模板

> **网络注意**：Worker 跑在 Cloudflare 边缘，`IRIX_API_BASE_URL` 必须是 Worker 能访问到的地址
> （公网域名或 Cloudflare Tunnel / FRP 地址）。内网裸 IP、`127.0.0.1` 只在本机 `npm run preview` 时可用。

## 五、目录结构

```
irix.config.ts                 # ★ 唯一需要改的连接配置
wrangler.jsonc / open-next.config.ts / .dev.vars.example
tools/
  mock-irix.mjs                # 本地 mock IriX-Node（admin / admin123）
  mock-extras.mjs              # 系统/容器/FRP/Bastille 等扩展端点夹具
app/
  layout.tsx                   # RootLayout：读配置 + 账户，注入 AppShell
  providers.tsx                # ConfigProvider 主题 / zhCN / AntdApp / 明暗模式
  page.tsx                     # 概览
  instances/page.tsx           # 实例列表
  instances/[uuid]/page.tsx    # 实例详情（8 个并行请求，部分失败不影响整页）
  containers/page.tsx          # 容器 / 镜像 / 卷 / 网络 / 归档
  jails/page.tsx               # Bastille jail
  frp/page.tsx                 # FRP 隧道
  system/page.tsx              # 运行模式 / 时间 / 负载 / 审计 / 防御 / Java / 配对
  cluster/page.tsx             # 集群 / 管理后端 / 保险库
  accounts/page.tsx            # 账户管理（管理员）
  settings/page.tsx            # 连接诊断与端点清单
  login/page.tsx               # 登录
  api/session/login|logout     # 会话路由（写 / 清 httpOnly Cookie）
  api/irix/[...path]/route.ts  # BFF 白名单代理（GET/POST/PUT/DELETE + multipart）
  api/console/ticket/route.ts  # 实时控制台 WS 票据（服务端读 Cookie 换直连地址）
components/
  AppShell.tsx                 # 侧栏（8 个模块）+ 顶栏 + 面包屑 + 账户菜单
  containers/…                 # 各页面 View
  instance/…                   # 实例详情子 Tab（日志/指标/插件/备份）
  FileBrowser.tsx              # 实例文件管理（读写/增删/压缩/票据/回收站）
  LogPanel.tsx                 # 通用日志面板（挂载即拉取 + 自动刷新）
  ConsoleTerminal.tsx          # 实时控制台（WS 优先，失败降级轮询）
  AccountsView.tsx             # 账户与端点权限
  JsonBlock.tsx                # JSON 面板
lib/
  irix/config.ts               # 环境变量 + irix.config.ts 解析
  irix/client.ts               # 服务端唯一出站入口（信封解析 / 错误 / 鉴权）
  irix/endpoints.ts            # 端点表 + 路径参数 + 方法级白名单
  irix/session.ts              # Cookie 会话读写 + 登录闸门
  irix/browser.ts              # 浏览器侧调用 BFF（含 FormData 上传）
  irix/use-action.ts           # 动作 hook（调用 + 提示 + 刷新）
  irix/types.ts                # 按文档整理的响应类型
  format.ts                    # 字节 / 时长 / 时间格式化
```

## 六、质量校验

```bash
npm run lint        # ESLint（含 React Compiler 规则）
npm run typecheck   # tsc --noEmit
npm run build       # Next.js 生产构建
npm run cf:build    # OpenNext → .open-next/worker.js
```

当前状态：四道检查全部通过。已在本地 mock 节点与 `wrangler` workerd 预览下逐页验证
（登录 → 概览 → 实例 → 容器 → Jail → 隧道 → 集群 → 系统 → 连接），
无 console 报错、无异常、无失败请求；容器日志弹窗、时间同步、实例历史日志/备份等交互均已实测。

---

## 七、与真实节点的差异（已按源码对齐）

对照 `IriX-Node-main` 的 `cmd/irix-node/*.go` 逐项核对后的结论，文档没写清的地方以源码为准：

| 项 | 真实行为 | 前端处理 |
| --- | --- | --- |
| 实例状态码 | `0=已停止 1=停止中 2=启动中 3=运行中`（**与 MCSManager 的 0/1/2/3 语义不同**） | `components/StatusTag.tsx` 按此映射，`isRunning()` 判定 2/3 |
| `InstanceDetail.started` | 是 **0/1 数字**，表示「进程曾启动」，不等于正在运行 | 运行态一律用 `status`，`started` 仅做类型兼容 |
| 概览图表 | 字段名是 **`chart`**（单数）且该版本恒为空数组 | 图为空时降级成 CPU/内存/磁盘仪表盘 |
| 概览资源 | `system.cpuUsage / memUsage / diskusage` 是 **0~1 小数** | 统一 ×100 显示百分比 |
| 玩家数 | 未运行/未解析时 `currentPlayers/maxPlayers = -1` | `< 0` 时显示 `—` |
| Java 运行时 | 条目含 `major` 与 `vendor` | 卸载按 `major` 调用，避免把 `version` 当版本号 |
| 容器 / Bastille | Windows 平台返回 **HTTP 501 + 中文字符串** | 页面显示告警条而不是报错崩溃 |
| `/api/backend/*` | 仅 backend 模式注册，daemon 模式下返回 **纯文本 404** | 集群页把失败项汇总到「部分数据不可用」提示 |
| 日志文本 | 后端输出 CRLF，且 `<pre>` 会吞掉起始换行 | `normalizeLogText()` 统一处理，避免 React #418 |
| `/api/files/` | 上游路径带结尾斜杠（Go ServeMux 子树模式） | 端点表用 `upstream` 字段还原 |

---

## 八、实时控制台（WebSocket）

实例详情的「控制台输出」优先走节点自带的实时通道，失败自动降级为 `outputlog` 轮询：

```
浏览器 ──GET /api/console/ticket──► BFF（读 httpOnly Cookie）
       ◄──{ wsUrl }───────────────
       ──WebSocket(wsUrl)──────────► IriX-Node /api/instance/console/ws?uuid&token
```

- **为什么直连节点**：浏览器建立 WebSocket 时无法自定义请求头，节点只对
  `/api/instance/console/ws` 允许 `?token=`（后端 `queryTokenAllowed`），所以 BFF 取到
  Cookie 后把带 token 的直连地址交给前端。
- **代价**：会话令牌会短暂暴露给页面 JS；节点也必须能被浏览器直接访问（隧道/公网地址）。
- **关闭方式**：设 `IRIX_CONSOLE_WS=0`，前端不再申请票据，始终用轮询（每 5 秒 `outputlog`）。
- **跨域/隧道**：WS 地址与 API 地址不同时，用 `IRIX_WS_BASE_URL` 单独指定（会自动把 http→ws、https→wss）。
- 连接细节：每 25 秒发 `ping` 文本帧保活（节点 90 秒无帧即断开）；断线后自动降级轮询，可点「重连」再试。
