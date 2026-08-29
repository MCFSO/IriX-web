import { useEffect, useState } from "react"
import { Button, Field, Input, Select, toastError } from "./ui"
import { Checkbox } from "@/components/ui/checkbox"

// 实例配置表单：创建 / 编辑共用。
// 字段与后端 InstanceConfig（daemon.go）一致；本节点是 MCSM 子集，无 TerminalOption/Docker 字段。

const TYPES = [
  { v: "universal", t: "通用（universal）" },
  { v: "minecraft/java", t: "Minecraft Java 版" },
  { v: "minecraft/bedrock", t: "Minecraft 基岩版" },
  { v: "java", t: "Java 程序" },
]

const CRLF = [
  { v: 2, t: "平台默认（推荐）" },
  { v: 0, t: "LF（\\n）" },
  { v: 1, t: "CRLF（\\r\\n）" },
]

const PING_TYPES = [
  { v: 0, t: "不探测" },
  { v: 1, t: "Minecraft Java 查询" },
  { v: 2, t: "Minecraft 基岩查询" },
]

function defaultForm() {
  return {
    nickname: "",
    startCommand: "",
    stopCommand: "stop",
    cwd: "",
    type: "universal",
    tag: "",
    ie: "utf-8",
    oe: "utf-8",
    fileCode: "utf-8",
    processType: "universal",
    crlf: 2,
    endTime: "",
    autoStart: false,
    autoRestart: false,
    ignore: false,
    pingIp: "127.0.0.1",
    pingPort: 25565,
    pingType: 0,
    vaultFiles: false,
  }
}

export function fromConfig(cfg = {}) {
  const f = defaultForm()
  if (!cfg) return f
  return {
    ...f,
    nickname: cfg.nickname ?? "",
    startCommand: cfg.startCommand ?? "",
    stopCommand: cfg.stopCommand ?? "stop",
    cwd: cfg.cwd ?? "",
    type: cfg.type || "universal",
    tag: (cfg.tag ?? []).join(","),
    ie: cfg.ie || "utf-8",
    oe: cfg.oe || "utf-8",
    fileCode: cfg.fileCode || "utf-8",
    processType: cfg.processType || "universal",
    crlf: cfg.crlf ?? 2,
    endTime: cfg.endTime ? new Date(cfg.endTime).toISOString().slice(0, 16) : "",
    autoStart: !!cfg.eventTask?.autoStart,
    autoRestart: !!cfg.eventTask?.autoRestart,
    ignore: !!cfg.eventTask?.ignore,
    pingIp: cfg.pingConfig?.ip ?? "127.0.0.1",
    pingPort: cfg.pingConfig?.port ?? 25565,
    pingType: cfg.pingConfig?.type ?? 0,
    vaultFiles: !!cfg.vaultFiles,
  }
}

export function toPayload(f) {
  return {
    nickname: f.nickname,
    startCommand: f.startCommand,
    stopCommand: f.stopCommand || "stop",
    cwd: f.cwd,
    type: f.type,
    tag: f.tag ? f.tag.split(",").map((s) => s.trim()).filter(Boolean) : [],
    ie: f.ie,
    oe: f.oe,
    fileCode: f.fileCode,
    processType: f.processType,
    crlf: Number(f.crlf),
    endTime: f.endTime ? new Date(f.endTime).getTime() : 0,
    eventTask: {
      autoStart: f.autoStart,
      autoRestart: f.autoRestart,
      ignore: f.ignore,
    },
    pingConfig: {
      ip: f.pingIp || "",
      port: Number(f.pingPort) || 0,
      type: Number(f.pingType),
    },
    vaultFiles: f.vaultFiles,
  }
}

export default function InstanceForm({ initial, onSubmit, submitText = "保存", busy }) {
  const [f, setF] = useState(() => fromConfig(initial))
  const [showAdvanced, setShowAdvanced] = useState(false)

  // 编辑模式：外部 initial 变化时同步（切实例）
  useEffect(() => {
    setF(fromConfig(initial))
  }, [initial])

  const set = (name, v) => setF((s) => ({ ...s, [name]: v }))

  const submit = async () => {
    if (!f.nickname.trim()) return toastError(new Error("实例名称不能为空"), "校验失败")
    if (!f.startCommand.trim()) return toastError(new Error("启动命令不能为空"), "校验失败")
    if (!f.cwd.trim()) return toastError(new Error("工作目录不能为空"), "校验失败")
    try {
      await onSubmit(toPayload(f))
    } catch (err) {
      toastError(err)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <Field label="实例名称" required>
        <Input value={f.nickname} onChange={(e) => set("nickname", e.target.value)} placeholder="我的服务器" />
      </Field>

      <Field label="启动命令" required hint="在实例工作目录中执行的启动命令，例如：java -Xmx2G -jar server.jar nogui">
        <Input
          value={f.startCommand}
          onChange={(e) => set("startCommand", e.target.value)}
          placeholder="java -jar server.jar nogui"
          spellCheck={false}
        />
      </Field>

      <Field label="停止命令" hint="停止时通过标准输入发送的命令（如 stop / end）">
        <Input value={f.stopCommand} onChange={(e) => set("stopCommand", e.target.value)} placeholder="stop" />
      </Field>

      <Field label="工作目录" required hint="实例文件与配置所在目录；所有文件管理操作都限定在该目录内">
        <Input value={f.cwd} onChange={(e) => set("cwd", e.target.value)} placeholder="D:\\servers\\my-server" spellCheck={false} />
      </Field>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="实例类型">
          <Select value={f.type} onChange={(e) => set("type", e.target.value)}>
            {TYPES.map((t) => (
              <option key={t.v} value={t.v}>{t.t}</option>
            ))}
          </Select>
        </Field>
        <Field label="标签" hint="逗号分隔，用于分类筛选">
          <Input value={f.tag} onChange={(e) => set("tag", e.target.value)} placeholder="生存服, 1.21" />
        </Field>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--muted)", cursor: "pointer" }}>
          <Checkbox checked={f.autoStart} onCheckedChange={(c) => set("autoStart", c === true)} />
          节点启动时自动启动
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--muted)", cursor: "pointer" }}>
          <Checkbox checked={f.autoRestart} onCheckedChange={(c) => set("autoRestart", c === true)} />
          崩溃自动重启（10 秒内最多 3 次）
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: "var(--muted)", cursor: "pointer" }}>
          <Checkbox checked={f.vaultFiles} onCheckedChange={(c) => set("vaultFiles", c === true)} />
          文件区加密（仅保险库节点生效）
        </label>
      </div>

      <div>
        <button
          type="button"
          className="link"
          style={{ background: "none", border: "none", padding: 0, fontSize: 12 }}
          onClick={() => setShowAdvanced((v) => !v)}
        >
          {showAdvanced ? "▾ 收起高级设置" : "▸ 高级设置（编码 / 换行 / 探测）"}
        </button>
      </div>

      {showAdvanced && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <Field label="输入编码">
              <Input value={f.ie} onChange={(e) => set("ie", e.target.value)} />
            </Field>
            <Field label="输出编码">
              <Input value={f.oe} onChange={(e) => set("oe", e.target.value)} />
            </Field>
            <Field label="文件编码">
              <Input value={f.fileCode} onChange={(e) => set("fileCode", e.target.value)} />
            </Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="命令换行符">
              <Select value={f.crlf} onChange={(e) => set("crlf", Number(e.target.value))}>
                {CRLF.map((t) => (
                  <option key={t.v} value={t.v}>{t.t}</option>
                ))}
              </Select>
            </Field>
            <Field label="到期时间" hint="留空 = 由节点自动填一年">
              <Input type="datetime-local" value={f.endTime} onChange={(e) => set("endTime", e.target.value)} />
            </Field>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 1fr", gap: 12 }}>
            <Field label="探测地址">
              <Input value={f.pingIp} onChange={(e) => set("pingIp", e.target.value)} />
            </Field>
            <Field label="端口">
              <Input type="number" value={f.pingPort} onChange={(e) => set("pingPort", e.target.value)} />
            </Field>
            <Field label="探测类型">
              <Select value={f.pingType} onChange={(e) => set("pingType", Number(e.target.value))}>
                {PING_TYPES.map((t) => (
                  <option key={t.v} value={t.v}>{t.t}</option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
        <Button variant="primary" onClick={submit} disabled={busy}>
          {submitText}
        </Button>
      </div>
    </div>
  )
}
