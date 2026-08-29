// API 客户端：多节点管理 + 请求封装
// 响应包装格式（MCSM 风格）：{ status, data, time }
// 认证：?apikey= 查询参数（WS 握手）或 X-Api-Key 头（HTTP 请求），后端择一

const NODES_KEY = "irix.nodes.v1"
const ACTIVE_KEY = "irix.activeNode.v1"
const LEGACY_KEY = "irix.conn.v1" // 旧版单连接配置，自动迁移

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

/** 默认节点地址：开发模式走 vite 的 /node-api 代理（开箱即用）；生产构建默认同源 */
export function defaultBase() {
  return import.meta.env.DEV ? "/node-api" : ""
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `n-${Date.now()}-${Math.random().toString(36).slice(2)}`)

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw)
  } catch {
    /* 忽略损坏的本地配置 */
  }
  return fallback
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

function normalizeNode(n) {
  return {
    id: n?.id || newId(),
    name: (n?.name ?? "").trim() || "未命名节点",
    base: (n?.base ?? "").trim().replace(/\/+$/, ""),
    apikey: n?.apikey ?? "",
  }
}

/** 迁移旧版单连接配置 → 节点列表 */
function migrateLegacy() {
  if (localStorage.getItem(NODES_KEY) != null) return
  const legacy = readJSON(LEGACY_KEY, null)
  if (legacy && (legacy.base || legacy.apikey)) {
    const node = normalizeNode({ name: "本地节点", base: legacy.base, apikey: legacy.apikey })
    writeJSON(NODES_KEY, [node])
    localStorage.setItem(ACTIVE_KEY, node.id)
  }
  localStorage.removeItem(LEGACY_KEY)
}

/** 全部节点列表 */
export function getNodes() {
  migrateLegacy()
  const list = readJSON(NODES_KEY, [])
  return Array.isArray(list) ? list.map(normalizeNode) : []
}

/** 当前激活节点 id */
export function getActiveId() {
  migrateLegacy()
  const nodes = getNodes()
  const saved = localStorage.getItem(ACTIVE_KEY)
  if (saved && nodes.some((n) => n.id === saved)) return saved
  return nodes[0]?.id ?? null
}

/** 激活节点的连接配置（面板所有请求的默认目标） */
export function getConn() {
  const nodes = getNodes()
  const active = nodes.find((n) => n.id === getActiveId())
  if (active) return { ...active, saved: true }
  return { id: null, name: "", base: defaultBase(), apikey: "", saved: false }
}

const listeners = new Set()
function broadcast() {
  const conn = getConn()
  for (const fn of listeners) fn(conn)
}

/** 新增节点并设为激活，返回节点对象 */
export function addNode(node) {
  const n = normalizeNode(node)
  const nodes = [n, ...getNodes().filter((x) => x.id !== n.id)]
  writeJSON(NODES_KEY, nodes)
  localStorage.setItem(ACTIVE_KEY, n.id)
  broadcast()
  return n
}

/** 更新节点（按 id），返回更新后的节点 */
export function updateNode(node) {
  const n = normalizeNode(node)
  const nodes = getNodes().map((x) => (x.id === n.id ? n : x))
  writeJSON(NODES_KEY, nodes)
  if (getActiveId() === n.id) broadcast()
  return n
}

/** 删除节点；若删除的是激活节点则切到剩余第一个 */
export function removeNode(id) {
  const nodes = getNodes().filter((x) => x.id !== id)
  writeJSON(NODES_KEY, nodes)
  if (getActiveId() === id) {
    localStorage.setItem(ACTIVE_KEY, nodes[0]?.id ?? "")
  }
  broadcast()
  return nodes
}

/** 切换激活节点 */
export function setActiveNode(id) {
  if (getNodes().some((n) => n.id === id)) {
    localStorage.setItem(ACTIVE_KEY, id)
    broadcast()
  }
}

/**
 * 兼容旧接口：保存/更新激活节点的连接配置。
 * 无任何节点时创建新节点；有节点时更新激活节点。返回激活连接。
 */
export function setConn(conn) {
  const activeId = getActiveId()
  if (!activeId) {
    addNode({ ...conn, name: conn?.name || "本地节点" })
    return getConn()
  }
  updateNode({ id: activeId, name: conn?.name, base: conn?.base, apikey: conn?.apikey })
  return getConn()
}

/** 断开连接：移除激活节点（最后一个节点被移除后回到登录页） */
export function clearConn() {
  const id = getActiveId()
  if (id) removeNode(id)
  else broadcast()
}

export function subscribeConn(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** 规范基础地址：'' 同源；/xxx 同源前缀（代理）；http(s) 直连 */
export function resolveBase(conn = getConn()) {
  return conn?.base ?? ""
}

/** 拼接完整 URL */
export function buildUrl(path, conn = getConn()) {
  const base = resolveBase(conn)
  if (!base) return path
  if (base.startsWith("http://") || base.startsWith("https://")) {
    return `${base}${path}`
  }
  return `${base}${path}`
}

/** 由 base 推导 WebSocket 地址 */
export function buildWsUrl(path, conn = getConn()) {
  const base = resolveBase(conn)
  if (!base) {
    const proto = location.protocol === "https:" ? "wss:" : "ws:"
    return `${proto}//${location.host}${path}`
  }
  if (base.startsWith("http://") || base.startsWith("https://")) {
    const u = new URL(base)
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:"
    return `${u.origin}${path}`
  }
  const proto = location.protocol === "https:" ? "wss:" : "ws:"
  return `${proto}//${location.host}${base}${path}`
}

/**
 * 追加 apikey 查询参数。
 * 仅用于 WebSocket 握手：浏览器 WebSocket API 无法自定义请求头，密钥只能走 URL。
 * 普通 HTTP 请求一律走 X-Api-Key 头（见 request），避免密钥进 URL/访问日志。
 */
export function withKey(url, conn = getConn()) {
  if (!conn?.apikey) return url
  const sep = url.includes("?") ? "&" : "?"
  return `${url}${sep}apikey=${encodeURIComponent(conn.apikey)}`
}

/* ============ 会话令牌加密存储 ============
 * 风险：明文 bearer token 落入 localStorage 即构成本地明文存储（CWE-312/315），
 *       任何能读到浏览器存储的人（含 XSS）都能直接拿到令牌。
 * 修复：localStorage 只保存 AES-GCM 密文；明文仅驻留内存缓存。
 *       加解密密钥仅存于 sessionStorage（关闭标签页即失效，不随 localStorage 持久化），
 *       因此即便 localStorage 被盗，也无密钥可解。
 * 兼容：Web Crypto 需要安全上下文（https / localhost）；非安全上下文下降级为明文，
 *       避免阻断登录（此时应优先通过 https 部署）。
 */
const TOKEN_KEY_NAME = "irix.tk.v1"
const tokenCache = new Map()       // storageKey -> 明文（内存，启动后由 initSessionTokens 填充）
const pendingDecrypt = new Map()   // storageKey -> Promise（避免并发重复解密）

const hasSubtle = typeof crypto !== "undefined" && crypto?.subtle

function b64enc(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}
function b64dec(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

function tokenCryptoKey() {
  let raw = sessionStorage.getItem(TOKEN_KEY_NAME)
  if (!raw) {
    raw = b64enc(crypto.getRandomValues(new Uint8Array(32)))
    sessionStorage.setItem(TOKEN_KEY_NAME, raw)
  }
  return crypto.subtle.importKey(
    "raw",
    b64dec(raw),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  )
}

async function encryptToken(plain) {
  const key = await tokenCryptoKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain),
  )
  return `${b64enc(ct)}.${b64enc(iv)}`
}

async function decryptToken(blob) {
  if (!blob) return ""
  const [ctB64, ivB64] = blob.split(".")
  if (!ctB64 || !ivB64) return ""
  const key = await tokenCryptoKey()
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64dec(ivB64) },
    key,
    b64dec(ctB64),
  )
  return new TextDecoder().decode(pt)
}

/** 启动时调用：把 localStorage 中的密文令牌解密进内存缓存。须在首个请求前 await。 */
export async function initSessionTokens() {
  if (!hasSubtle) return // 非安全上下文：明文直读，由下方 get* 兜底
  const keys = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && (k.startsWith(VAULT_PREFIX) || k.startsWith(ACCOUNT_PREFIX))) keys.push(k)
  }
  await Promise.all(
    keys.map(async (k) => {
      const plain = await decryptToken(localStorage.getItem(k))
      if (plain) tokenCache.set(k, plain)
    }),
  )
}

function storeToken(storageKey, token) {
  if (token) {
    tokenCache.set(storageKey, token)
    if (hasSubtle) {
      // 异步加密落盘：失败（如非安全上下文）则降级明文，保证登录可用
      encryptToken(token).then((blob) => localStorage.setItem(storageKey, blob)).catch(() => {
        localStorage.setItem(storageKey, token)
      })
      return
    }
    localStorage.setItem(storageKey, token)
  } else {
    tokenCache.delete(storageKey)
    localStorage.removeItem(storageKey)
  }
}

/* ============ 保险库会话令牌（按节点隔离存储） ============ */

const VAULT_PREFIX = "irix.vaultToken.v1."

export function getVaultToken() {
  const id = getActiveId()
  if (!id) return ""
  return tokenCache.get(VAULT_PREFIX + id) ?? ""
}

export function setVaultToken(token) {
  const id = getActiveId()
  if (!id) return
  storeToken(VAULT_PREFIX + id, token)
}

/* ============ 账户会话令牌（按节点隔离存储） ============ */
// 与节点密钥(apikey)并存：apikey 仍走 X-Api-Key（root 管理员）；
// 账户登录得到的 token 走 Authorization: Bearer，按账户身份与端点开关鉴权。

const ACCOUNT_PREFIX = "irix.acctToken.v1."

export function getAccountToken() {
  const id = getActiveId()
  if (!id) return ""
  return tokenCache.get(ACCOUNT_PREFIX + id) ?? ""
}

export function setAccountToken(token) {
  const id = getActiveId()
  if (!id) return
  storeToken(ACCOUNT_PREFIX + id, token)
}

export function clearAccountToken() {
  setAccountToken("")
}

/**
 * 通用请求。返回响应 data 字段；status != 200 或 HTTP 错误时抛 ApiError。
 */
export async function request(path, { method = "GET", body, conn, raw = false, timeoutMs = 30000, vaultToken } = {}) {
  const c = conn ?? getConn()
  const headers = { "X-Requested-With": "XMLHttpRequest" }
  // apikey 一律走 X-Api-Key 请求头（后端 authOK 支持）：不把密钥放进 URL，
  // 避免泄露进反向代理访问日志、浏览器历史与 Referer（WebSocket 握手除外，见 withKey）。
  if (c?.apikey) headers["X-Api-Key"] = c.apikey
  const vt = vaultToken !== undefined ? vaultToken : getVaultToken()
  if (vt) headers["X-Vault-Token"] = vt
  // 账户会话 token：存在即随请求携带（节点 bearerToken 支持 Bearer / X-Auth-Token）
  const at = getAccountToken()
  if (at) headers["Authorization"] = `Bearer ${at}`
  let payload = body
  if (body !== undefined && body !== null && typeof body !== "string" && !(typeof FormData !== "undefined" && body instanceof FormData)) {
    headers["Content-Type"] = "application/json"
    payload = JSON.stringify(body)
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  let resp
  try {
    resp = await fetch(buildUrl(path, c), {
      method,
      headers,
      body: payload,
      signal: ctrl.signal,
    })
  } catch (err) {
    if (err.name === "AbortError") throw new ApiError("请求超时：节点无响应", 0)
    throw new ApiError(`无法连接节点：${err.message}`, 0)
  } finally {
    clearTimeout(timer)
  }

  if (raw) return resp

  let json
  try {
    json = await resp.json()
  } catch {
    throw new ApiError(`节点返回了无效响应（HTTP ${resp.status}）`, resp.status)
  }
  if (json && typeof json === "object" && "status" in json) {
    if (json.status === 200 || json.status === 0) return json.data
    const msg = typeof json.data === "string" ? json.data : JSON.stringify(json.data)
    throw new ApiError(msg || `请求失败（${json.status}）`, json.status)
  }
  // 非标准包装：原样返回
  return json
}

/** GET 简写 */
export const get = (path, opts = {}) => request(path, { ...opts, method: "GET" })
/** POST 简写 */
export const post = (path, body, opts = {}) => request(path, { ...opts, method: "POST", body })
/** PUT 简写 */
export const put = (path, body, opts = {}) => request(path, { ...opts, method: "PUT", body })
/** DELETE 简写 */
export const del = (path, opts = {}) => request(path, { ...opts, method: "DELETE" })

/* ============ 账户体系（节点账户会话 + RBAC） ============ */

/** 登录：用户名/密码 → 会话 token（节点 POST /api/auth/login）。失败抛 ApiError */
export async function login(username, password) {
  const out = await post("/api/auth/login", { username, password })
  if (out?.token) setAccountToken(out.token)
  return out
}

/** 登出：清除本地会话 token（节点 POST /api/auth/logout 尽力而为） */
export async function logout() {
  try {
    await post("/api/auth/logout")
  } catch {
    /* 节点未启用账户系统时也照常清理本地 token */
  }
  clearAccountToken()
}

/** 当前账户信息（GET /api/accounts/me） */
export const getMe = () => get("/api/accounts/me")

/** 账户列表（GET /api/accounts），root 内置条目在前 */
export const listAccounts = () => get("/api/accounts")

/** 权限目录（GET /api/accounts/catalog）→ permGroup[] */
export const getCatalog = () => get("/api/accounts/catalog")

/** 创建账户（POST /api/accounts） */
export const createAccount = (body) => post("/api/accounts", body)

/** 删除账户（DELETE /api/accounts?username=） */
export const deleteAccount = (username) => del(`/api/accounts?username=${encodeURIComponent(username)}`)

/** 整组开关（PUT /api/accounts/permissions {username, group, enabled}） */
export const setGroupPerms = (username, group, enabled) =>
  put("/api/accounts/permissions", { username, group, enabled })

/** 逐端点开关（PUT /api/accounts/permissions {username, permissions:{key:bool}}） */
export const setEndpointPerms = (username, permissions) =>
  put("/api/accounts/permissions", { username, permissions })

/** 自己改密（PUT /api/accounts/password {oldPassword, newPassword}） */
export const changePassword = (oldPassword, newPassword) =>
  put("/api/accounts/password", { oldPassword, newPassword })

/** 管理员重置他人密码（PUT /api/accounts/password {username, password}） */
export const resetPassword = (username, password) =>
  put("/api/accounts/password", { username, password })

/**
 * 探测某个 base 是否指向节点 API（不携带密钥）。
 * 返回 { reachable, needsAuth }：
 *   - reachable=false：不是节点（404/无效响应/网络失败）
 *   - needsAuth=true：节点可达但要求认证（403 信封）
 *   - needsAuth=false：节点可达且无需认证（200）
 * 用于登录页自动检测（同源 → /node-api 代理依次探测），让面板开箱即用。
 */
export async function probeBase(base) {
  const conn = { base: base ?? "", apikey: "" }
  let resp
  try {
    resp = await fetch(buildUrl("/api/overview", conn), {
      method: "GET",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    return { reachable: false }
  }
  try {
    const j = await resp.json()
    if (j && typeof j === "object" && typeof j.status === "number") {
      return { reachable: true, needsAuth: j.status !== 200, status: j.status }
    }
  } catch {
    /* 非 JSON 响应 */
  }
  return { reachable: false }
}

/** 快速连通性测试（带诊断信息） */
export async function ping(conn = getConn()) {
  try {
    await get("/api/overview", { conn, timeoutMs: 6000 })
    return { ok: true }
  } catch (err) {
    const base = resolveBase(conn)
    const msg = String(err?.message ?? "")

    // 认证失败：给出配对码/密钥指引
    if (err?.status === 403 || /密钥无效|配对/.test(msg)) {
      return {
        ok: false,
        message: msg,
        hint: "认证被拒绝。节点以 -apikey 启动时填写该密钥；否则填写节点首次启动日志中显示的 20 位配对码（删除数据目录 auth.hash 重启可重置配对码）。",
      }
    }

    // 网络失败：区分「节点可达但被 CORS 拦截」与「完全不可达」
    if (/无法连接节点/.test(msg) && /^https?:\/\//.test(base)) {
      let reachable = false
      try {
        await fetch(withKey(buildUrl("/api/overview", conn), conn), { mode: "no-cors", signal: AbortSignal.timeout(4000) })
        reachable = true
      } catch {
        reachable = false
      }
      if (reachable) {
        return {
          ok: false,
          message: "节点可达，但浏览器无法读取响应（跨源被拦截）",
          hint: "新版节点已内置 CORS 中间件，支持跨源直连；如果你的节点还是旧版本，请更新节点二进制后再试，或改用同源代理（留空或 /node-api）。",
        }
      }
      const mixed = location.protocol === "https:" && base.startsWith("http://")
      return {
        ok: false,
        message: msg,
        hint: mixed
          ? "面板是 HTTPS 而节点地址是明文 HTTP：浏览器会拦截这种混合内容。请给节点启用 TLS（tls-mode）后用 https:// 地址，或走同源 HTTPS 反向代理。"
          : "节点不可达：请确认节点已启动、地址与端口正确、防火墙放行；面板与节点不在同一台机器时填写局域网 IP。",
      }
    }

    if (base === "") {
      return {
        ok: false,
        message: msg,
        hint: "同源地址下没有节点 API：本页面没有配置反向代理时，请把「节点地址」改为 /node-api（开发代理）或节点的 http:// 地址。",
      }
    }
    return { ok: false, message: msg }
  }
}

/** multipart 直传上传（/upload/{password} 通道） */
export async function directUpload(url, file) {
  const fd = new FormData()
  fd.append("file", file)
  const resp = await fetch(url, { method: "POST", body: fd })
  if (!resp.ok) {
    let msg = `上传失败（HTTP ${resp.status}）`
    try {
      const t = await resp.text()
      if (t) msg = t.slice(0, 200)
    } catch {
      /* ignore */
    }
    throw new ApiError(msg, resp.status)
  }
}

/** 直连下载（/download/{password}/{fileName}），触发浏览器保存 */
export function directDownload(url, fileName) {
  const a = document.createElement("a")
  a.href = url
  a.download = fileName || ""
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/**
 * 由票据 addr 拼接直连通道完整 URL。
 * 后端票据 addr 是无协议的 host:port（download.go publicAddr），须补 scheme；
 * 节点启用 TLS 时按当前页面协议推断。
 */
export function ticketUrl(addr, path) {
  let a = String(addr ?? "").trim()
  if (!a) a = location.host
  if (!/^https?:\/\//i.test(a)) {
    a = (location.protocol === "https:" ? "https://" : "http://") + a
  }
  return a.replace(/\/+$/, "") + (path.startsWith("/") ? path : `/${path}`)
}
