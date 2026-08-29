// 格式化工具

/** 字节数 → 人类可读（二进制单位） */
export function fmtSize(n) {
  if (n == null || isNaN(n)) return "—"
  n = Number(n)
  const unit = 1024
  if (n < unit) return `${n} B`
  const units = ["KB", "MB", "GB", "TB", "PB"]
  let i = -1
  do {
    n /= unit
    i++
  } while (n >= unit && i < units.length - 1)
  return `${n.toFixed(n >= 100 ? 0 : 1)} ${units[i]}`
}

/** 字节速率 → /s */
export function fmtRate(n) {
  if (n == null || isNaN(n)) return "—"
  return `${fmtSize(n)}/s`
}

/** 百分比小数（0-1 或 0-100）→ 百分比字符串 */
export function fmtPercent(v) {
  if (v == null || isNaN(v)) return "—"
  v = Number(v)
  if (v <= 1.0001 && v >= 0) v *= 100
  return `${v.toFixed(1)}%`
}

/** Unix 秒 → 本地时间 */
export function fmtTime(unixSec) {
  if (!unixSec) return "—"
  const d = new Date(Number(unixSec) * 1000)
  return d.toLocaleString("zh-CN", { hour12: false })
}

/** 秒数 → 运行时长 */
export function fmtUptime(sec) {
  if (sec == null || isNaN(sec) || sec < 0) return "—"
  sec = Math.floor(Number(sec))
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const parts = []
  if (d) parts.push(`${d}天`)
  if (h || d) parts.push(`${h}时`)
  if (m || h || d) parts.push(`${m}分`)
  parts.push(`${s}秒`)
  return parts.join("")
}

/** 状态码 → 中文标签 */
export const STATUS = {
  [-1]: { text: "忙", cls: "busy", label: "忙" },
  0: { text: "已停止", cls: "stop", label: "已停止" },
  1: { text: "停止中", cls: "busy", label: "停止中" },
  2: { text: "启动中", cls: "busy", label: "启动中" },
  3: { text: "运行中", cls: "run", label: "运行中" },
}

export function statusInfo(code) {
  return STATUS[code] ?? { text: String(code), cls: "stop", label: "未知" }
}

/** 转义 HTML（防日志注入） */
export function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

/** 路径拼接（实例文件路径，均为 / 开头） */
export function joinPath(base, name) {
  if (base === "/" || base === "") return `/${name}`
  return `${base.replace(/\/+$/, "")}/${name}`
}

export function parentPath(p) {
  const parts = p.split("/").filter(Boolean)
  parts.pop()
  return "/" + parts.join("/")
}

export function baseName(p) {
  return p.split("/").filter(Boolean).pop() ?? "/"
}
