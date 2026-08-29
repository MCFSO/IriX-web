import { useCallback, useEffect, useRef, useState } from "react"
import { buildWsUrl, get, withKey } from "../lib/api"
import { ansiLine } from "../lib/ansi"

const MAX_LINES = 6000

export default function Terminal({ uuid, status }) {
  const [lines, setLines] = useState([])
  const [conn, setConnState] = useState("connecting") // connecting | live | fallback | closed
  const [autoScroll, setAutoScroll] = useState(true)
  const [cmd, setCmd] = useState("")
  const scrollRef = useRef(null)
  const wsRef = useRef(null)
  const sinceRef = useRef(Date.now())
  const histRef = useRef([])
  const histIdxRef = useRef(-1)
  const closedByUser = useRef(false)
  const inputRef = useRef(null)
  const idRef = useRef(0)

  const addLines = useCallback((chunk, sys = false) => {
    setLines((prev) => {
      const items = String(chunk)
        .replace(/\r\n/g, "\n")
        .split("\n")
        .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ""))
        .map((text) => ({ id: ++idRef.current, text, sys }))
      return [...prev, ...items].slice(-MAX_LINES)
    })
    sinceRef.current = Date.now()
  }, [])

  const sendCommand = useCallback(
    async (text) => {
      const line = text.trim()
      if (!line) return
      histRef.current = [line, ...histRef.current.filter((h) => h !== line)].slice(0, 50)
      histIdxRef.current = -1
      addLines(`> ${line}`, true)
      const ws = wsRef.current
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(line)
        return
      }
      try {
        await get(`/api/protected_instance/command?uuid=${encodeURIComponent(uuid)}&command=${encodeURIComponent(line)}`)
      } catch {
        addLines("[节点] 命令发送失败（实例未在运行？）", true)
      }
    },
    [uuid, addLines],
  )

  // WebSocket 连接（失败回退 outputlog 轮询）
  useEffect(() => {
    let alive = true
    let timer = null
    let reconnectDelay = 1500
    let fallbackMode = false

    const startFallback = () => {
      if (!alive || fallbackMode) return
      fallbackMode = true
      setConnState("fallback")
      addLines("[节点] WebSocket 不可用，已回退到轮询模式", true)
      const poll = async () => {
        if (!alive || !fallbackMode) return
        try {
          const out = await get(`/api/protected_instance/outputlog?uuid=${encodeURIComponent(uuid)}&size=512`)
          if (out) {
            setLines(() => {
              const items = String(out)
                .replace(/\r\n/g, "\n")
                .split("\n")
                .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ""))
                .map((text) => ({ id: ++idRef.current, text, sys: false }))
              return items.slice(-MAX_LINES)
            })
          }
        } catch {
          /* 轮询失败静默 */
        }
        timer = setTimeout(poll, 1500)
      }
      poll()
    }

    const connect = () => {
      if (!alive) return
      const url = withKey(
        buildWsUrl(`/api/instance/console/ws?uuid=${encodeURIComponent(uuid)}&since=${sinceRef.current}`),
      )
      let ws
      try {
        ws = new WebSocket(url)
      } catch {
        startFallback()
        return
      }
      wsRef.current = ws
      let heartbeat = null
      let handshakeFailed = false

      ws.onopen = () => {
        if (!alive) return
        setConnState("live")
        heartbeat = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send("ping")
        }, 30000)
      }
      ws.onmessage = (e) => {
        if (typeof e.data === "string") addLines(e.data)
      }
      ws.onerror = () => {
        handshakeFailed = true
      }
      ws.onclose = () => {
        if (heartbeat) clearInterval(heartbeat)
        if (!alive || closedByUser.current) return
        if (handshakeFailed) {
          startFallback()
          return
        }
        addLines("[节点] 控制台连接断开，正在重连…", true)
        timer = setTimeout(connect, reconnectDelay)
        reconnectDelay = Math.min(reconnectDelay * 1.6, 12000)
      }
    }

    connect()
    return () => {
      alive = false
      closedByUser.current = true
      if (timer) clearTimeout(timer)
      try {
        wsRef.current?.close()
      } catch {
        /* ignore */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uuid])

  // 自动滚动
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [lines, autoScroll])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    if (!nearBottom && autoScroll) setAutoScroll(false)
    if (nearBottom && !autoScroll) setAutoScroll(true)
  }

  const onKey = (e) => {
    if (e.key === "Enter") {
      sendCommand(cmd)
      setCmd("")
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      const h = histRef.current
      if (!h.length) return
      histIdxRef.current = Math.min(histIdxRef.current + 1, h.length - 1)
      setCmd(h[histIdxRef.current])
    } else if (e.key === "ArrowDown") {
      e.preventDefault()
      histIdxRef.current -= 1
      if (histIdxRef.current < 0) {
        histIdxRef.current = -1
        setCmd("")
      } else {
        setCmd(histRef.current[histIdxRef.current])
      }
    }
  }

  const connInfo = {
    connecting: ["busy", "连接中"],
    live: ["run", "实时"],
    fallback: ["busy", "轮询"],
    closed: ["stop", "已断开"],
  }[conn]

  return (
    <div className="term" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 420 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 12px", borderBottom: "1px solid var(--line)", fontSize: 11.5, color: "var(--muted)" }}>
        <span className={`dot ${connInfo[0]}`} />
        <span>控制台 · {connInfo[1]}</span>
        <span style={{ color: "var(--dim)" }}>{lines.length.toLocaleString()} 行</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} />
            自动滚动
          </label>
          <button type="button" className="link" style={{ background: "none", border: "none", fontSize: 11.5 }} onClick={() => setLines([])}>
            清屏
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="term-lines"
        onScroll={onScroll}
        style={{ flex: 1, padding: "10px 12px", minHeight: 0, maxHeight: "calc(100vh - 320px)" }}
        onClick={() => inputRef.current?.focus()}
      >
        {lines.length === 0 && (
          <div style={{ color: "var(--dim)", fontStyle: "italic" }}>
            {Number(status) === 3 ? "等待输出…" : "实例未运行 —— 启动后这里会显示控制台输出。"}
          </div>
        )}
        {lines.map((l) => (
          <div key={l.id} style={{ color: l.sys ? "var(--brand)" : undefined }} className="term-line">
            {ansiLine(l.text, l.id)}
          </div>
        ))}
      </div>

      <div className="term-cmd">
        <span className="prompt">{Number(status) === 3 ? "❯" : "·"}</span>
        <input
          ref={inputRef}
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={onKey}
          placeholder={Number(status) === 3 ? "输入命令，回车发送（↑ 历史）" : "实例未运行，无法发送命令"}
          spellCheck={false}
          disabled={Number(status) !== 3}
        />
      </div>
    </div>
  )
}
