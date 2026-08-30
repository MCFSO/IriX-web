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
    <div style={{ display: "flex", flexDirection: "column", gap: 10, height: "calc(100vh - 250px)", minHeight: 460 }}>
      {/* 黑色终端面板 */}
      <div className="term" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
        <div className="term-bar">
          <span className={`dot ${connInfo[0]}`} />
          <span>控制台 · {connInfo[1]}</span>
          <span style={{ color: "#5d6673" }}>{lines.length.toLocaleString()} 行</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} />
              自动滚动
            </label>
            <button type="button" style={{ background: "none", border: "none", fontSize: 11.5, cursor: "pointer" }} onClick={() => setLines([])}>
              清屏
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="term-lines"
          onScroll={onScroll}
          style={{ flex: 1, padding: "10px 12px", minHeight: 0 }}
          onClick={() => inputRef.current?.focus()}
        >
          {lines.length === 0 && (
            <div style={{ color: "#5d6673", fontStyle: "italic" }}>
              {Number(status) === 3 ? "等待输出…" : "实例未运行 —— 启动后这里会显示控制台输出。"}
            </div>
          )}
          {lines.map((l) => (
            <div key={l.id} style={{ color: l.sys ? "#e8a15c" : undefined }} className="term-line">
              {ansiLine(l.text, l.id)}
            </div>
          ))}
        </div>
      </div>

      {/* 命令输入栏（终端下方独立白条） */}
      <div className="cmd-bar">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: "none" }}>
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
        <input
          ref={inputRef}
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={onKey}
          placeholder={Number(status) === 3 ? "输入命令按回车发送，使用上下键选择历史命令" : "实例未运行，无法发送命令"}
          spellCheck={false}
          disabled={Number(status) !== 3}
        />
      </div>
    </div>
  )
}
