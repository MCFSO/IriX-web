import { useEffect, useMemo, useState } from "react"
import { usePanel, ErrorCard, PageHead, Spark, StatusBadge, Empty, Progress, toast } from "../components/ui"
import { Link } from "../lib/router"
import { get, getNodes, setActiveNode } from "../lib/api"
import { useConn } from "../lib/hooks"
import { fmtRate, fmtSize, fmtUptime } from "../lib/format"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

/* 全节点健康摘要：并行拉取各节点概览与实例数，点击切换节点（仅多节点时显示） */
function FleetStrip() {
  const conn = useConn()
  const [items, setItems] = useState(null) // [{ id, name, base, online, cpu, mem, running, total }]

  useEffect(() => {
    let alive = true
    const tick = async () => {
      const list = getNodes()
      if (list.length < 2) {
        if (alive) setItems(null)
        return
      }
      const rs = await Promise.allSettled(
        list.map(async (n) => {
          const c = { base: n.base, apikey: n.apikey }
          const ov = await get("/api/overview", { conn: c, timeoutMs: 6000 })
          let running = null
          let total = null
          try {
            const inst = await get("/api/service/remote_service_instances?page=1&page_size=300", { conn: c, timeoutMs: 8000 })
            const arr = Array.isArray(inst?.data) ? inst.data : Array.isArray(inst) ? inst : []
            total = arr.length
            running = arr.filter((i) => Number(i.status) === 3).length
          } catch {
            /* 实例数获取失败不影响在线状态显示 */
          }
          return {
            id: n.id,
            name: n.name,
            base: n.base,
            online: true,
            cpu: ov?.system?.cpuUsage != null ? Number(ov.system.cpuUsage) * 100 : null,
            mem: ov?.system?.memUsage != null ? Number(ov.system.memUsage) * 100 : null,
            running,
            total,
          }
        }),
      )
      if (!alive) return
      setItems(
        rs.map((r, i) =>
          r.status === "fulfilled"
            ? r.value
            : { id: list[i].id, name: list[i].name, base: list[i].base, online: false, cpu: null, mem: null, running: null, total: null },
        ),
      )
    }
    tick()
    const t = setInterval(tick, 30000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  if (!items || items.length < 2) return null

  const switchTo = (id) => {
    if (id === conn.id) return
    setActiveNode(id)
    toast("已切换节点")
  }

  return (
    <Card style={{ marginBottom: 12 }}>
      <CardContent style={{ padding: "12px 16px" }}>
        <div className="h-eyebrow" style={{ marginBottom: 9 }}>全部节点 · {items.length}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {items.map((n) => {
            const active = n.id === conn.id
            return (
              <button
                key={n.id}
                type="button"
                className={`fleet-chip${active ? " active" : ""}`}
                title={active ? "当前节点" : `切换到「${n.name}」`}
                onClick={() => switchTo(n.id)}
              >
                <span className={`dot ${n.online ? "run" : "stopx"}`} />
                <span style={{ textAlign: "left" }}>
                  <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "var(--ink)" }}>
                    {n.name}
                    {active && <span style={{ color: "var(--brand)", marginLeft: 6, fontSize: 10.5 }}>当前</span>}
                  </span>
                  <span className="mono-num" style={{ display: "block", fontSize: 10.5, color: "var(--dim)", marginTop: 1 }}>
                    {n.online
                      ? `${n.cpu != null ? `CPU ${n.cpu.toFixed(0)}%` : "在线"}${n.total != null ? ` · 运行 ${n.running ?? "?"}/${n.total}` : ""}`
                      : "不可达"}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

function StatCard({ label, value, sub, spark, color, progress }) {
  return (
    <Card>
      <CardContent>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div className="h-eyebrow" style={{ marginBottom: 8 }}>{label}</div>
            <div className="mono-num" style={{ fontSize: 21, fontWeight: 700, lineHeight: 1 }}>{value}</div>
            {sub && <div style={{ color: "var(--dim)", fontSize: 11.5, marginTop: 7, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</div>}
          </div>
          {spark && <Spark points={spark} color={color} width={104} height={30} />}
        </div>
        {progress != null && <div style={{ marginTop: 12 }}><Progress value={progress} /></div>}
      </CardContent>
    </Card>
  )
}

export default function Dashboard() {
  const { overview, instances, nodeError, history } = usePanel()
  const sys = overview?.system ?? null
  const remote = overview?.remote?.[0] ?? null

  const instList = useMemo(() => (Array.isArray(instances) ? instances : []), [instances])
  const running = instList.filter((i) => Number(i.status) === 3).length

  const cpu = sys ? Number(sys.cpuUsage) * 100 : null
  const mem = sys ? Number(sys.memUsage) * 100 : null
  const memUsed = sys && sys.totalmem ? sys.totalmem - sys.freemem : null
  const disk = sys ? Number(sys.diskusage) * 100 : null

  return (
    <div>
      <PageHead
        eyebrow="DASHBOARD"
        title="节点总览"
        desc={sys ? `${sys.type} · ${sys.platform} ${sys.release ?? ""} · ${sys.hostname}` : "连接中…"}
      />

      {nodeError && <ErrorCard error={nodeError} retry={() => location.reload()} />}

      <FleetStrip />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
        <StatCard
          label="CPU 使用率"
          value={cpu != null ? `${cpu.toFixed(1)}%` : "—"}
          sub={sys?.node ? `守护进程 Go ${sys.node}` : ""}
          spark={history.cpu}
          color="var(--brand)"
          progress={cpu}
        />
        <StatCard
          label="内存"
          value={mem != null ? `${mem.toFixed(1)}%` : "—"}
          sub={sys ? `${fmtSize(memUsed)} / ${fmtSize(sys.totalmem)}` : ""}
          spark={history.mem}
          color="var(--info)"
          progress={mem}
        />
        <StatCard
          label="磁盘（数据目录）"
          value={disk != null ? `${disk.toFixed(1)}%` : "—"}
          sub={sys ? `${fmtSize(sys.diskused)} / ${fmtSize(sys.disktotal)}` : ""}
          progress={disk}
        />
        <StatCard
          label="网络"
          value={sys ? `${fmtRate(sys.networkDownload)} ↓` : "—"}
          sub={sys ? `${fmtRate(sys.networkUpload)} ↑` : ""}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 12, marginTop: 12 }} className="dash-grid">
        {/* 实例概览 */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12.5 }}>实例</CardTitle>
            <Link to="/instances" className="link" style={{ fontSize: 12 }}>全部实例 →</Link>
          </CardHeader>
          <CardContent>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "6px 0 12px" }}>
              <span className="mono-num" style={{ fontSize: 26, fontWeight: 700, color: running ? "var(--run)" : "var(--ink)" }}>
                {running}
              </span>
              <span style={{ color: "var(--dim)" }}>/ {instList.length} 运行中</span>
            </div>
            {instList.length === 0 ? (
              <Empty title="还没有实例" desc="创建一个实例来托管游戏服务器" />
            ) : (
              <div style={{ display: "flex", flexDirection: "column" }}>
                {instList.slice(0, 8).map((inst) => (
                  <Link
                    key={inst.instanceUuid}
                    to={`/instances/${inst.instanceUuid}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "8px 4px",
                      borderTop: "1px solid var(--line)",
                      textDecoration: "none",
                      color: "var(--ink)",
                    }}
                    className="dash-inst-row"
                  >
                    <StatusBadge code={inst.status} />
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12.5 }}>
                      {inst.config?.nickname || inst.instanceUuid}
                    </span>
                    {inst.processInfo?.cpu != null && (
                      <span className="mono-num" style={{ color: "var(--dim)", fontSize: 11.5 }}>
                        {Number(inst.processInfo.cpu).toFixed(1)}% · {fmtSize(inst.processInfo.memory)}
                      </span>
                    )}
                  </Link>
                ))}
                {instList.length > 8 && (
                  <div style={{ textAlign: "center", paddingTop: 8, color: "var(--dim)", fontSize: 11.5 }}>
                    … 还有 {instList.length - 8} 个实例
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 节点信息 */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12.5 }}>节点信息</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="kv">
              <dt>守护进程</dt>
              <dd>
                IriX Node <Badge variant="outline" className="text-orange-400 bg-orange-400/10 border-orange-400/30" style={{ marginLeft: 6 }}>v{overview?.version ?? "—"}</Badge>
              </dd>
              <dt>节点 UUID</dt>
              <dd className="mono-num" style={{ fontSize: 11.5 }}>{remote?.uuid ?? "—"}</dd>
              <dt>运行时长</dt>
              <dd>{sys ? fmtUptime(sys.uptime) : "—"}</dd>
              <dt>数据目录</dt>
              <dd style={{ fontSize: 11.5 }}>{sys?.cwd ?? "—"}</dd>
              <dt>实例总数</dt>
              <dd>{remote?.instance?.total ?? instList.length}</dd>
              <dt>运行中</dt>
              <dd>{remote?.instance?.running ?? running}</dd>
              <dt>进程内存</dt>
              <dd>{overview?.process ? fmtSize(overview.process.memory) : "—"}</dd>
              <dt>监听端口</dt>
              <dd className="mono-num">{remote?.port ?? "—"}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
