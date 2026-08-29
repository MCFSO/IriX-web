import { useMemo } from "react"
import { usePanel, ErrorCard, PageHead, Spark, StatusBadge, Empty, Progress } from "../components/ui"
import { Link } from "../lib/router"
import { fmtRate, fmtSize, fmtUptime } from "../lib/format"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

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
