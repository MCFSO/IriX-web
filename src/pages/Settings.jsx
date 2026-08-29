import { useEffect, useMemo, useState } from "react"
import { ErrorCard, PageHead, usePanel } from "../components/ui"
import { get } from "../lib/api"
import { useConn } from "../lib/hooks"
import { Link } from "../lib/router"
import { fmtSize, fmtTime } from "../lib/format"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

export default function Settings() {
  const conn = useConn()
  const { overview, nodeError } = usePanel()
  const [load, setLoad] = useState(null)

  useEffect(() => {
    get("/api/load")
      .then(setLoad)
      .catch(() => setLoad(null))
  }, [conn.id])

  const startTime = useMemo(() => {
    const up = overview?.system?.uptime
    if (up == null) return null
    return fmtTime(Date.now() / 1000 - up)
  }, [overview])

  // 安全状态评估（基于连接模式与页面自身协议）
  const security = useMemo(() => {
    const b = (conn.base ?? "").trim()
    const pagePlain = location.protocol === "http:"
    const localHost = ["localhost", "127.0.0.1", "::1"].includes(location.hostname)
    let mode = "同源代理"
    if (b.startsWith("/")) mode = "同源前缀代理"
    else if (b.startsWith("https://")) mode = "HTTPS 直连"
    else if (b.startsWith("http://")) mode = "HTTP 直连"
    const warnings = []
    const notes = []
    if (mode === "HTTP 直连") {
      warnings.push("直连明文节点：API 流量在网络上未加密，可被窃听。建议节点以 tls-mode=auto 启用 TLS，并改用 https:// 直连。")
    }
    if (pagePlain && !localHost) {
      warnings.push("面板本身通过明文 HTTP 提供服务：登录密钥走网络明文传输。建议在反向代理上启用 HTTPS 并全站跳转。")
    } else if (pagePlain && localHost && mode !== "HTTP 直连") {
      notes.push("本机回环访问：面板流量不出本机，网络窃听风险低。")
    }
    if (!b) {
      notes.push("面板与节点同源：浏览器同源策略隔离跨站脚本对节点 API 的访问。")
    } else if (!b.startsWith("/")) {
      notes.push("节点已内置 CORS 中间件（回显 Origin + 凭据），跨源直连可用；生产环境仍建议同源反代 + HTTPS，以强密钥为主要防线。")
    }
    return { mode, ok: warnings.length === 0, warnings, notes }
  }, [conn.base])

  return (
    <div style={{ maxWidth: 760 }}>
      <PageHead
        eyebrow="SETTINGS"
        title="设置"
        desc="节点信息、运行参数与面板安全状态"
        actions={<Link to="/nodes" className="link" style={{ fontSize: 12.5, alignSelf: "flex-end" }}>节点管理 →</Link>}
      />

      {nodeError && <ErrorCard error={nodeError} />}

      <Card style={{ marginBottom: 12 }}>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>安全状态</CardTitle>
          <Badge variant="outline" className={security.ok ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" : "text-amber-400 bg-amber-400/10 border-amber-400/30"}>{security.ok ? "无警告" : "有建议"}</Badge>
        </CardHeader>
        <CardContent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <dl className="kv">
            <dt>连接模式</dt>
            <dd>{security.mode}</dd>
            <dt>密钥传输</dt>
            <dd>
              <code style={{ color: "var(--info)", fontSize: 11.5 }}>X-Api-Key</code> 请求头
              <div style={{ fontSize: 11, color: "var(--dim)", marginTop: 2 }}>
                不出现在 URL / 访问日志 / 浏览器历史中；WebSocket 握手因浏览器限制仍走 URL 查询参数。
              </div>
            </dd>
            <dt>密钥存储</dt>
            <dd>
              仅保存在本机浏览器 localStorage（按节点分别保存）
              <div style={{ fontSize: 11, color: "var(--dim)", marginTop: 2 }}>在「节点管理」页移除节点即清除；面板无第三方脚本（CSP 限制 self）。</div>
            </dd>
          </dl>
          {security.warnings.map((w) => (
            <div key={w} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: "var(--warn)", lineHeight: 1.7 }}>
              <span className="dot busy" style={{ marginTop: 5 }} />
              <span>{w}</span>
            </div>
          ))}
          {security.notes.map((n) => (
            <div key={n} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12, color: "var(--muted)", lineHeight: 1.7 }}>
              <span className="dot run" style={{ marginTop: 5 }} />
              <span>{n}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12 }}>节点信息</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="kv">
              <dt>版本</dt>
              <dd>IriX Node v{overview?.version ?? "—"}</dd>
              <dt>平台</dt>
              <dd>{overview?.system ? `${overview.system.type} · ${overview.system.platform} ${overview.system.release ?? ""}` : "—"}</dd>
              <dt>主机名</dt>
              <dd>{overview?.system?.hostname ?? "—"}</dd>
              <dt>数据目录</dt>
              <dd style={{ fontSize: 11.5 }}>{overview?.system?.cwd ?? "—"}</dd>
              <dt>节点 UUID</dt>
              <dd className="mono-num" style={{ fontSize: 11 }}>{overview?.remote?.[0]?.uuid ?? "—"}</dd>
              <dt>守护进程</dt>
              <dd>{overview?.system?.node ?? "—"}</dd>
              <dt>启动时间</dt>
              <dd>{startTime ?? "—"}</dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12 }}>负载调谐</CardTitle>
            <Badge variant="outline" className={load ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" : "text-muted-foreground bg-muted/60"}>{load ? load.state : "未启用"}</Badge>
          </CardHeader>
          <CardContent>
            {load ? (
              <dl className="kv">
                <dt>当前状态</dt>
                <dd>{load.state}</dd>
                <dt>生效时间</dt>
                <dd>{fmtTime(load.since / 1000)}</dd>
                <dt>GOMAXPROCS</dt>
                <dd className="mono-num">{load.gomaxprocs} / {load.numCPU} 核</dd>
                <dt>GC 目标</dt>
                <dd className="mono-num">{load.gcPercent}%</dd>
                <dt>CPU 占用</dt>
                <dd className="mono-num">{(Number(load.cpuBusy) * 100).toFixed(1)}%</dd>
                <dt>Goroutines</dt>
                <dd className="mono-num">{load.goroutines}</dd>
                <dt>堆内存</dt>
                <dd className="mono-num">{fmtSize(load.heapAlloc)}</dd>
              </dl>
            ) : (
              <div style={{ color: "var(--dim)", fontSize: 12 }}>
                节点未开启负载自适应调谐（-load-tune=false），或接口不可用。
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card style={{ marginTop: 12 }}>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>关于面板</CardTitle>
        </CardHeader>
        <CardContent style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.9 }}>
          本面板是 IriX Node 守护进程的 Web 管理端（React + Vite，零运行时依赖）。
          所有操作直接调用节点 HTTP API（MCSManager 兼容风格），认证凭据仅保存在浏览器本地存储中。
          跨域部署说明见项目 README：同源反向代理或 vite 开发代理。
        </CardContent>
      </Card>
    </div>
  )
}
