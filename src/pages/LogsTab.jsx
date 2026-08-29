import { useCallback, useEffect, useState } from "react"
import { Button, Confirm, ErrorCard, Input, Spinner, toast, toastError } from "../components/ui"
import { del, get } from "../lib/api"
import { ansiLine, stripAnsi } from "../lib/ansi"

export default function LogsTab({ uuid }) {
  const [mode, setMode] = useState("recent") // recent | search
  const [recent, setRecent] = useState(null) // 文本
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [keyword, setKeyword] = useState("")
  const [result, setResult] = useState(null) // {items, total}
  const [confirmClear, setConfirmClear] = useState(false)

  const loadRecent = useCallback(async (tail = 500) => {
    setLoading(true)
    try {
      const out = await get(`/api/instance/logs?uuid=${encodeURIComponent(uuid)}&tail=${tail}`)
      setRecent(typeof out === "string" ? out : "")
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [uuid])

  useEffect(() => {
    loadRecent()
  }, [loadRecent])

  const doSearch = async () => {
    setLoading(true)
    try {
      const out = await get(
        `/api/instance/logs/query?uuid=${encodeURIComponent(uuid)}&keyword=${encodeURIComponent(keyword)}&maxLines=500`,
      )
      setResult({ items: out?.items ?? [], total: out?.total ?? 0 })
      setError(null)
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  const doClear = async () => {
    try {
      await del(`/api/instance/logs?uuid=${encodeURIComponent(uuid)}`)
      toast("日志已清空")
      setConfirmClear(false)
      setRecent("")
      setResult(null)
    } catch (err) {
      toastError(err)
    }
  }

  const lines = useCallback((text) => {
    if (text == null) return []
    return String(text)
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ""))
  }, [])

  const recentLines = lines(recent)

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        <Button size="sm" variant={mode === "recent" ? "primary" : ""} onClick={() => setMode("recent")}>最近日志</Button>
        <Button size="sm" variant={mode === "search" ? "primary" : ""} onClick={() => setMode("search")}>关键词检索</Button>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Button size="sm" variant="ghost" onClick={() => loadRecent(2000)}>加载 2000 行</Button>
          <Button size="sm" variant="ghost" onClick={() => loadRecent(0)}>加载全部</Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmClear(true)}>清空日志</Button>
        </div>
      </div>

      {error && <ErrorCard error={error} retry={loadRecent} />}

      {mode === "search" && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <div style={{ flex: 1, maxWidth: 420 }}>
            <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="关键词（不区分大小写）" onKeyDown={(e) => e.key === "Enter" && doSearch()} />
          </div>
          <Button onClick={doSearch} disabled={loading}>搜索</Button>
          {result && <span style={{ fontSize: 11.5, color: "var(--dim)", alignSelf: "center" }}>命中 {result.total} 行</span>}
        </div>
      )}

      <div className="term">
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: "calc(100vh - 340px)", minHeight: 300 }}>
          {loading ? (
            <div className="empty" style={{ padding: "20px 0" }}><Spinner /> 加载日志…</div>
          ) : mode === "recent" ? (
            recentLines.length === 0 ? (
              <div style={{ color: "var(--dim)", fontStyle: "italic" }}>暂无日志（若节点未开启 -instance-log，仅保留运行中实例的内存日志）</div>
            ) : (
              recentLines.map((l, i) => <div key={i}>{ansiLine(l, i)}</div>)
            )
          ) : result === null ? (
            <div style={{ color: "var(--dim)", fontStyle: "italic" }}>输入关键词后点击搜索</div>
          ) : result.items.length === 0 ? (
            <div style={{ color: "var(--dim)", fontStyle: "italic" }}>没有匹配的行</div>
          ) : (
            result.items.map((l, i) => <div key={i}>{ansiLine(stripAnsi(l), i)}</div>)
          )}
        </div>
      </div>

      {confirmClear && (
        <Confirm
          title="清空实例日志"
          message="将清空该实例的持久化日志文件与内存日志缓冲，不可恢复。"
          danger
          confirmText="清空"
          onClose={() => setConfirmClear(false)}
          onConfirm={doClear}
        />
      )}
    </div>
  )
}
