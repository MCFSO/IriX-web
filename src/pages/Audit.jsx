import { useCallback, useEffect, useRef, useState } from "react"
import { Button, Empty, ErrorCard, PageHead, Spinner, toast } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { get } from "../lib/api"
import { ansiLine, stripAnsi } from "../lib/ansi"

const MAX_LINES = 5000

export default function Audit() {
  const [lines, setLines] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [auto, setAuto] = useState(false)
  const sinceRef = useRef(0)
  const autoRef = useRef(false)
  autoRef.current = auto
  const idRef = useRef(0)

  const append = useCallback((chunk) => {
    if (!chunk) return
    const items = String(chunk)
      .split("\n")
      .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ""))
      .map((text) => ({ id: ++idRef.current, text }))
    setLines((prev) => [...prev, ...items].slice(-MAX_LINES))
  }, [])

  const load = useCallback(
    async ({ tail } = {}) => {
      setLoading(true)
      try {
        const q = tail != null ? `tail=${tail}` : `since=${sinceRef.current}`
        const out = await get(`/api/audit/log?${q}`)
        const text = String(out ?? "")
        if (tail != null) {
          sinceRef.current = Date.now()
          setLines(
            text
              .split("\n")
              .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ""))
              .map((text) => ({ id: ++idRef.current, text }))
              .slice(-MAX_LINES),
          )
        } else {
          sinceRef.current = Date.now()
          append(text)
        }
        setError(null)
      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
      }
    },
    [append],
  )

  useEffect(() => {
    load({ tail: 500 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 自动刷新：since 增量拉取
  useEffect(() => {
    if (!auto) return
    const t = setInterval(() => {
      load({ since: sinceRef.current }).catch(() => {})
    }, 5000)
    return () => clearInterval(t)
  }, [auto, load])

  const clearLocal = () => {
    sinceRef.current = Date.now()
    setLines([])
    toast("已清空本地视图（节点审计日志文件不受影响）")
  }

  const exportTxt = () => {
    const text = lines.map((l) => l.text).join("\n")
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `irix-audit-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div>
      <PageHead
        eyebrow="AUDIT"
        title="审计日志"
        desc="节点记录的每一次 API 请求（来源 IP / 方法路径 / 状态码 / 耗时 / 请求体前缀）；apikey 已由节点打码"
        actions={
          <>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)", cursor: "pointer" }}>
              <Checkbox checked={auto} onCheckedChange={(c) => setAuto(c)} />
              自动刷新（5s）
            </label>
            <Button size="sm" onClick={() => load({ tail: 500 })} disabled={loading}>刷新</Button>
            <Button size="sm" onClick={() => load({ tail: 2000 })} disabled={loading}>加载 2000 行</Button>
            <Button size="sm" variant="ghost" onClick={clearLocal}>清空视图</Button>
            <Button size="sm" variant="ghost" onClick={exportTxt} disabled={!lines.length}>导出</Button>
          </>
        }
      />

      {error && (() => {
        const is404 = error.status === 404 || /HTTP 404/i.test(String(error.message ?? ""))
        if (is404) {
          return (
            <Card style={{ marginBottom: 12, borderColor: "rgba(255,196,107,0.5)" }}>
              <CardContent style={{ display: "flex", gap: 10, alignItems: "flex-start", lineHeight: 1.8 }}>
                <span className="dot busy" style={{ marginTop: 6 }} />
                <div style={{ fontSize: 12.5 }}>
                  <div style={{ fontWeight: 600, color: "var(--warn)", marginBottom: 4 }}>
                    当前连接的节点版本过旧，不支持审计日志接口
                  </div>
                  <div style={{ color: "var(--muted)", fontSize: 12 }}>
                    审计接口 <code style={{ color: "var(--info)" }}>GET /api/audit/log</code> 是近期随面板一起加入节点的。
                    请用仓库里重新编译的节点替换正在运行的旧版节点后重启：
                  </div>
                  <div className="mono-num" style={{ background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 5, padding: "8px 12px", marginTop: 8, fontSize: 11.5, color: "var(--ink)" }}>
                    cd IriX-Node{"\n"}go build -o irix-node.exe .{"\n"}（停止旧节点进程后，用新的 irix-node.exe 以相同参数重启）
                  </div>
                  <div style={{ color: "var(--dim)", fontSize: 11.5, marginTop: 6 }}>
                    仓库内已编译好的 IriX-Node/irix-node.exe 同样可用；面板其他功能不受影响。
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        }
        return <ErrorCard error={error} retry={() => load({ tail: 500 })} />
      })()}

      <div className="term">
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: "calc(100vh - 220px)", minHeight: 320, fontSize: 12 }}>
          {loading && lines.length === 0 ? (
            <div style={{ color: "var(--dim)" }}><Spinner size={12} /> 加载审计日志…</div>
          ) : lines.length === 0 ? (
            <Empty title="暂无审计记录" desc={error ? undefined : "面板与节点的每次交互都会出现在这里（若节点以 -audit-log=false 启动则不落盘）"} />
          ) : (
            lines.map((l) => <div key={l.id}>{ansiLine(stripAnsi(l.text), l.id)}</div>)
          )}
        </div>
      </div>

      <div style={{ marginTop: 8, fontSize: 11, color: "var(--dim)" }}>
        共 {lines.length.toLocaleString()} 行 · 只读视图 · 审计日志落盘位置由节点数据目录决定（{">"}logs/audit.log，含轮转 .1）
      </div>
    </div>
  )
}
