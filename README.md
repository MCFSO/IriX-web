# IriX-web

IriX Node 守护进程（[`IriX-Node/`](https://github.com/MCFSO/IriX-Node)）的 Web 管理面板。React 19 + Vite + Tailwind CSS 4，UI 基于 **shadcn 组件库**（base-rhea 风格 + neutral 配色，@base-ui/react 底层），深色主题。

## 快速开始（打开就能用）

```powershell
npm install
npm run dev        # 打开 http://localhost:5173
```

1. 打开即进入面板；首次使用没有任何节点时，会直接落在侧边栏「**节点**」页；
2. 点「+ 添加节点」：表单会**自动探测节点**（同源 → `/node-api` 开发代理依次尝试）并自动填好地址；
3. 填上密钥即可：节点用 `-apikey xxx` 启动就填 `xxx`；否则填节点启动日志里打印的**配对码**；未启用认证可留空；
4. 点「添加并连接」——完成，总览/实例等数据随之出现。

> **管理多个节点**：侧边栏「节点」页随时「+ 添加节点」（名称 + 地址 + 密钥），一键切换当前节点；总览/实例/审计等所有数据随切换整体刷新。每个节点凭据独立保存，保险库解锁令牌按节点隔离。
>
> 忘记配对码：删除节点数据目录下的 `auth.hash` 重启节点即生成新配对码（添加节点表单里有折叠指引）。
> `IRIX_NODE_URL` 环境变量可改开发代理目标：
> ```powershell
> $env:IRIX_NODE_URL = "http://192.168.1.5:23333"
> npm run dev
> ```

## 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 双击打开 `dist/index.html` 完全不能用 | 浏览器禁止 file:// 下发请求。用 `npm run dev` / `npm run preview`，或由任意 HTTP 服务托管 `dist/` |
| 直连节点地址报「跨源策略拦截」 | 新版节点已内置 CORS 中间件，跨源直连可用；仍报拦截说明节点二进制是旧版 → 更新节点，或改用同源代理（留空或 `/node-api`） |
| 报「API 密钥无效」 | 密钥不对。见添加节点表单里「找不到密钥」折叠说明（apikey / 配对码 / 重置方法） |
| 面板 HTTPS 而节点是 http:// | 浏览器拦截混合内容。给节点开 `-tls-mode` 用 https:// 地址，或走同源 HTTPS 反代 |
| 提示「节点不可达」 | 节点未启动 / 地址端口不对 / 防火墙。节点在别的机器上要填局域网 IP 并让节点 `-bind 0.0.0.0` |

## 功能

| 页面 | 能力 |
| --- | --- |
| 总览 | 节点 CPU/内存/磁盘/网络实时指标（自采样曲线）、实例状态速览、节点信息 |
| 实例 | 创建 / 导入目录 / 编辑 / 删除、启动 / 停止 / 重启 / 强杀、搜索筛选 |
| 实例·终端 | WebSocket 实时控制台（断线 `since` 补发、ANSI 着色、命令历史、轮询回退） |
| 实例·文件 | 浏览 / 上传 / 下载（票据直连）/ 在线编辑 / 重命名 / 复制 / 打包 / 解压 / 回收站 |
| 实例·备份 | 快照（任务化进度）/ 下载 / 恢复 / 删除 |
| 实例·监控 | 进程 CPU/内存/网络、在线玩家、TPS、15 分钟历史曲线 |
| 实例·日志 | 历史日志（tail/全部）、关键词检索、清空 |
| 实例·插件 | plugins/ 与 mods/ 目录 jar 元数据（名称/版本/图标/描述） |
| 实例·设置 | 完整 `InstanceConfig` 编辑（事件任务、编码、探测等） |
| 容器 | 能力探测；Docker（容器/镜像/卷/网络，创建/构建/拉取/日志/执行/统计/克隆/限额）；Bastille（发行版 bootstrap、jail 管理、rdr 端口转发） |
| 隧道 | FRP 隧道：frpc 二进制上传、openfrp / sakurafrp / 自建 frps 配置、启停与日志 |
| 集群 | 对等节点、同步区（/mirrors）浏览与上传下载、节点间实例数据拉取（进度轮询） |
| 保险库 | 初始化向导（TOTP + 恢复令牌 + 证书签名绑定）、解锁、用户列表、改密、数据迁移进度、加密备份导出 |
| 审计 | 节点审计日志查看（tail/since 增量、自动刷新、导出）。依赖后端接口 `GET /api/audit/log`，规格与参考实现见 [`docs/backend-requirements.md`](./docs/backend-requirements.md)（由后端侧实现；未实现时页面显示「版本过旧」提示卡片） |
| 节点 | **多节点管理**：按需添加/编辑/移除节点（名称+地址+密钥）、一键切换当前节点、后台可达性探测 |
| 设置 | 安全状态评估、负载调谐状态、节点信息 |

## 开发

```powershell
npm install
npm run dev      # http://localhost:5173
```

面板通过 `/node-api` 前缀代理访问节点 API。代理目标默认 `http://127.0.0.1:12346`，可用环境变量覆盖：

```powershell
$env:IRIX_NODE_URL = "http://192.168.1.5:23333"
npm run dev
```

添加节点时「节点地址」填 `/node-api` 即可走代理；`npm run preview` 时同样可用。
新版节点已内置 CORS（回显 Origin + 凭据、预检直通），因此**跨源直连也直接可用**：
「节点地址」直接填 `http(s)://节点IP:端口` 即可，无需代理。

## 生产部署

构建产物是纯静态文件（`dist/`），用任意反向代理托管，并把 `/api`、`/download`、`/upload`（含 WebSocket）转发到节点：

```powershell
npm run build    # 输出 dist/（构建时自动注入 CSP 与 Referrer-Policy）
```

**Nginx 示例**（面板与节点同域，添加节点时「节点地址」留空；含安全加固）：

```nginx
server {
    # 显式 server_name：只有该域名可达面板（防 DNS rebinding，见下方安全模型）
    server_name panel.example.com;
    listen 80;
    # 全站跳 HTTPS（建议）
    return 301 https://$host$request_uri;
}

server {
    server_name panel.example.com;
    listen 443 ssl;
    ssl_certificate     /etc/letsencrypt/live/panel.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/panel.example.com/privkey.pem;

    root /srv/irix-web/dist;
    index index.html;

    # 安全响应头（构建产物已带 CSP/Referrer-Policy meta，这里再加一层）
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    add_header Referrer-Policy no-referrer always;

    location / {
        try_files $uri /index.html;   # hash 路由
    }
    location /api/ {
        proxy_pass http://127.0.0.1:12346;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";   # 控制台 WebSocket
        client_max_body_size 2g;                 # 大文件上传
    }
    location /download/ { proxy_pass http://127.0.0.1:12346; }
    location /upload/   { proxy_pass http://127.0.0.1:12346; }
}

# 其他 Host 一律拒绝（DNS rebinding 防护）
server { listen 80 default_server; listen 443 ssl default_server; return 444; }
```

> 节点建议只监听回环（`-bind 127.0.0.1`），由反代对外提供服务；
> 若节点启用 TLS（`-tls-mode auto`），把 `proxy_pass` 换成 `https://` 即可（自签证书需在反代层处理信任）。

## 安全模型（重要）

**CORS 不是服务端访问控制。** 它只限制「浏览器跨源读取响应」；curl/脚本不受约束。
新版节点已内置 CORS 中间件（有 Origin 时回显来源 + 凭据、预检 204 直通、暴露
Content-Disposition），因此面板支持三种连接形态：

- **同源反代**（推荐生产拓扑）：面板与节点同域，浏览器同源策略天然隔离跨站访问；
- **开发代理**：vite 的 `/node-api` 前缀，开发/预览即开即用；
- **跨源直连**：节点地址直接填 `http(s)://host:port`。

跨源直连可用后，**API 密钥成为浏览器侧的第一道也是主要防线**——任何网页都无法凭空
获得你的密钥；但密钥一旦泄露（或节点未启用认证），任何网页都能操控节点。因此：

1. **HTTPS**：面板与节点之间的流量必须加密（节点 `-tls-mode auto/manual`；反代上证书）。面板在明文 HTTP 非回环场景下会给出警告（设置页「安全状态」）。
2. **密钥传输**：面板所有 API 请求用 `X-Api-Key` 请求头携带密钥（不进 URL/访问日志/浏览器历史）；仅 WebSocket 握手因浏览器 API 限制走 URL 查询参数。密钥只存本机浏览器 localStorage，移除节点即清除。
3. **密钥强度与轮换**：`-apikey` 用高强度随机串；配对码同理，且泄露后删除 `{data}/auth.hash` 重启即可重置。节点审计日志（`{data}/logs/audit.log`）会把查询参数中的 apikey 打码，建议定期查阅。
4. **Host 校验防 DNS rebinding**（同源反代部署时）：恶意网页可通过 DNS rebinding 让浏览器带着你的域名访问 127.0.0.1。上面 Nginx 配置用显式 `server_name` + `default_server return 444` 拒绝非本域名请求。
5. **纵深防御**：构建产物自带 CSP（`script-src 'self'`，无第三方脚本；`connect-src` 因直连模式放开 http/ws 等 scheme）与 `Referrer-Policy: no-referrer`；面板输出全部经 React 转义，无 `dangerouslySetInnerHTML` 注入点。
6. **强认证**：多用户/敏感数据场景启用保险库（`-vault`，TOTP+密码+证书签名三重认证，数据落盘加密）；面板保险库页已实现完整初始化/解锁流程（预检直通设计保证保险库锁定时仍能解锁）。
7. **暴露面最小化**：不要把节点端口直接暴露公网；需要远程访问时优先走带 TLS 的反向代理。

## API 契约文档

开发期间从后端源码逐字段提取的契约文档位于 [`docs/api/`](./docs/api/)：

- `01-instance-core.md` —— 实例 CRUD/生命周期/控制台 WS/日志/指标/插件
- `02-files-storage.md` —— 文件管理、票据直连、回收站、备份快照、JDK/核心下载
- `03-containers.md` —— Docker 与 Bastille 全端点
- `04-vault-cluster-frp.md` —— 保险库、集群、FRP 隧道

## 已知后端问题

> 后端（`IriX-Node/`）由维护者自行实现；下面两个问题已连同完整契约与参考实现写入
> [`docs/backend-requirements.md`](./docs/backend-requirements.md)，前端不做任何后端代码改动。

- **审计日志接口缺失**：前端「审计」页需要 `GET /api/audit/log`（tail/since，只读）。接口规格与可直接采纳的参考实现见 `docs/backend-requirements.md` P0；实现后审计页自动可用。
- **集群同步区相对路径 bug**：`GET /api/cluster/files/list` 与 `GET /api/cluster/sync/list` 在节点以**相对路径** `-data` 启动时会把同步区根拼接两次（`dev-node-data\mirrors\dev-node-data\mirrors`）。用绝对路径 `-data` 启动即正常。定位与修复建议见 `docs/backend-requirements.md` P1。
- `/api/instance/plugins` 空实例返回 `items: null`（前端已做容错）。

## 项目结构

```
src/
  lib/          api 客户端（连接/认证/票据）、hash 路由、hooks、ANSI、TOTP/证书签名
  components/   布局（侧边栏 + 虹膜状态环）、共享组件层（shadcn 封装，保持原 API）、实例表单
  components/ui/ shadcn 组件（card/table/dialog/tabs/badge/select/checkbox/alert/sonner 等 19 个）
  pages/        各功能页（全部基于 shadcn 组件）；containers/ 为 Docker/Bastille 标签页
docs/api/       后端 API 契约文档
```
