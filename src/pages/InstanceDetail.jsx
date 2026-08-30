import { useCallback, useState } from "react"
import { Play, RotateCw, Square, X } from "lucide-react"
import { usePanel, Button, Confirm, ErrorCard, Spinner, StatusBadge, Tabs, toast, toastError } from "../components/ui"
import { Link, useRoute } from "../lib/router"
import { get } from "../lib/api"
import { usePoll } from "../lib/hooks"
import Terminal from "./Terminal"
import Files from "./Files"
import Backups from "./Backups"
import Monitor from "./Monitor"
import LogsTab from "./LogsTab"
import Plugins from "./Plugins"
import InstanceSettings from "./InstanceSettings"

const TAB_DEFS = [
  { id: "terminal", label: "终端" },
  { id: "files", label: "文件" },
  { id: "backups", label: "备份" },
  { id: "monitor", label: "监控" },
  { id: "logs", label: "日志" },
  { id: "plugins", label: "插件" },
  { id: "settings", label: "设置" },
]

export default function InstanceDetail({ uuid }) {
  const { parts, navigate } = useRoute()
  const { refresh } = usePanel()
  const [tab, setTab] = useState(parts[2] && TAB_DEFS.some((t) => t.id === parts[2]) ? parts[2] : "terminal")
  const [pending, setPending] = useState(null)
  const [killConfirm, setKillConfirm] = useState(false)

  const { data: inst, error, refresh: reload, setData } = usePoll(() => get(`/api/instance?uuid=${encodeURIComponent(uuid)}`), 4000, [uuid])

  const switchTab = useCallback(
    (id) => {
      setTab(id)
      navigate(`/instances/${uuid}/${id === "terminal" ? "" : id}`)
    },
    [uuid, navigate],
  )

  const act = async (action, label) => {
    setPending(action)
    try {
      await get(`/api/protected_instance/${action}?uuid=${encodeURIComponent(uuid)}`)
      toast(label)
      await reload()
      refresh()
    } catch (err) {
      toastError(err)
    } finally {
      setPending(null)
    }
  }

  if (error && !inst) {
    return (
      <div>
        <ErrorCard error={error} retry={reload} />
        <Link to="/instances" className="link">← 返回实例列表</Link>
      </div>
    )
  }
  if (!inst) {
    return (
      <div className="empty" style={{ padding: "15vh 0" }}>
        <Spinner /> 加载实例…
      </div>
    )
  }

  const s = Number(inst.status)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, height: "100%" }}>
      {/* 头部：图标 + 名称 + 状态（左） / 操作按钮（右） */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <path d="M9 22V12h6v10" />
            </svg>
            <span className="page-title">{inst.config?.nickname || "未命名"}</span>
            <StatusBadge code={inst.status} />
          </div>
          <div className="mono-num" style={{ color: "var(--dim)", fontSize: 11.5, marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {inst.instanceUuid}
            {inst.config?.cwd ? ` · ${inst.config.cwd}` : ""}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {s === 0 && (
            <Button variant="run" disabled={!!pending} onClick={() => act("open", "启动中…")}>
              <Play size={13} /> 启动
            </Button>
          )}
          {(s === 3 || s === 1) && (
            <Button disabled={!!pending} onClick={() => act("stop", "已发送停止命令")}>
              <Square size={13} /> 关闭
            </Button>
          )}
          {(s === 3 || s === 1) && (
            <Button disabled={!!pending} onClick={() => act("restart", "重启中…")}>
              <RotateCw size={13} /> 重启
            </Button>
          )}
          {(s === 3 || s === 2 || s === 1) && (
            <Button
              disabled={!!pending}
              onClick={() => setKillConfirm(true)}
              className="border-red-500/40 bg-transparent text-red-600 shadow-none hover:bg-red-500/10 hover:text-red-600"
            >
              <X size={13} /> 终止
            </Button>
          )}
          {pending && <span style={{ alignSelf: "center", fontSize: 11.5, color: "var(--warn)" }}>操作中…</span>}
        </div>
      </div>

      {error && <ErrorCard error={error} retry={reload} />}

      <Tabs tabs={TAB_DEFS} active={tab} onChange={switchTab} />

      <div key={tab} style={{ flex: 1, minHeight: 0 }} className="page-enter">
        {tab === "terminal" && <Terminal uuid={uuid} status={inst.status} />}
        {tab === "files" && <Files uuid={uuid} />}
        {tab === "backups" && <Backups uuid={uuid} />}
        {tab === "monitor" && <Monitor uuid={uuid} status={inst.status} />}
        {tab === "logs" && <LogsTab uuid={uuid} />}
        {tab === "plugins" && <Plugins uuid={uuid} />}
        {tab === "settings" && <InstanceSettings inst={inst} onSaved={() => { reload(); setData(null) }} />}
      </div>

      {killConfirm && (
        <Confirm
          title="强制终止进程"
          message="强制终止会立即杀死进程（等价 kill -9），不会执行停止命令，未保存的进度可能丢失。仅在实例无法正常停止时使用。"
          danger
          confirmText="强制终止"
          onConfirm={() => {
            setKillConfirm(false)
            act("kill", "已强制终止")
          }}
          onClose={() => setKillConfirm(false)}
        />
      )}
    </div>
  )
}
