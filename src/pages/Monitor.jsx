import { useMemo } from "react"
import { ErrorCard, Empty, Spinner } from "../components/ui"
import { usePoll } from "../lib/hooks"
import { get } from "../lib/api"
import { fmtRate, fmtSize, fmtUptime } from "../lib/format"
import { Card, CardContent } from "@/components/ui/card"

function Chart({ samples, width = 720, height = 160, field, color, label, unit }) {
  const { line, max } = useMemo(() => {
    if (!samples || samples.length < 2) return { line: null, max: 1 }
    const vals = samples.map((s) => Number(s[field]) || 0)
    const m = Math.max(...vals, 1)
    const step = width / (samples.length - 1)
    const pts = vals.map((v, i) => `${(i * step).toFixed(1)},${(height - 8 - (v / m) * (height - 24)).toFixed(1)}`)
    return { line: pts.join(" "), max: m }
  }, [samples, width, height, field])

  return (
    <div>
      <div style={{ fontSize: 11, color: "var(--dim)", marginBottom: 4 }}>
        {label}
        {samples?.length > 1 && <span className="mono-num" style={{ float: "right" }}>峰值 {unit === "MB" ? fmtSize(max * 1024 * 1024) : unit === "bps" ? fmtRate(max) : `${max.toFixed(1)}${unit}`}</span>}
      </div>
      {line ? (
        <svg width="100%" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ display: "block", background: "var(--bg)", borderRadius: 4, border: "1px solid var(--line)" }}>
          <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : (
        <div style={{ height: 120, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--dim)", fontSize: 11.5, background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 4 }}>
          采样数据不足（实例运行约 30 秒后开始累积）
        </div>
      )}
    </div>
  )
}

export default function Monitor({ uuid, status }) {
  const stats = usePoll(() => get(`/api/instance/stats?uuid=${encodeURIComponent(uuid)}`), 3000, [uuid])
  const metrics = usePoll(() => get(`/api/instance/metrics?uuid=${encodeURIComponent(uuid)}&minutes=15`), 15000, [uuid])

  const s = stats.data ?? {}
  const samples = metrics.data?.samples ?? []
  const running = Number(status) === 3

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {(stats.error || metrics.error) && <ErrorCard error={stats.error ?? metrics.error} retry={stats.refresh} />}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        {[
          { label: "CPU", value: running ? `${Number(s.cpuPercent ?? 0).toFixed(1)}%` : "—" },
          { label: "内存", value: running ? `${Number(s.memoryMb ?? 0).toFixed(0)} MB` : "—" },
          { label: "PID", value: s.pid ? String(s.pid) : "—" },
          { label: "运行时长", value: s.uptimeSec ? fmtUptime(s.uptimeSec) : "—" },
          { label: "在线玩家", value: s.players != null ? `${s.players}${s.maxPlayers != null ? ` / ${s.maxPlayers}` : ""}` : "—" },
          { label: "TPS", value: s.tps != null ? s.tps.toFixed(2) : "—" },
          { label: "下行", value: s.networkDownloadBps ? fmtRate(s.networkDownloadBps) : "—" },
          { label: "上行", value: s.networkUploadBps ? fmtRate(s.networkUploadBps) : "—" },
        ].map((c) => (
          <Card key={c.label}>
            <CardContent>
              <div className="h-eyebrow" style={{ marginBottom: 6 }}>{c.label}</div>
              <div className="mono-num" style={{ fontSize: 17, fontWeight: 700 }}>{c.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {samples.length === 0 && running && (
        <div className="empty" style={{ padding: "12px 0" }}>
          <Spinner size={13} /> 等待指标采样（每 15 秒一条）…
        </div>
      )}
      {samples.length > 0 && (
        <>
          <Card>
            <CardContent>
              <Chart samples={samples} field="cpu" color="var(--brand)" label="CPU 使用率（%）" unit="%" />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Chart samples={samples} field="memoryMb" color="var(--info)" label="内存占用（MB）" unit="MB" />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Chart samples={samples} field="downloadBps" color="var(--run)" label="下行速率（B/s）" unit="bps" />
            </CardContent>
          </Card>
        </>
      )}
      {!running && samples.length === 0 && <Empty title="实例未运行" desc="启动后这里会展示实时的 CPU / 内存 / 网络指标与历史曲线" />}
    </div>
  )
}
