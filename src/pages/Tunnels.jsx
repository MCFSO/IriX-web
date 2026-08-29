import { useCallback, useEffect, useRef, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Field, Input, Modal, PageHead, Select, Spinner, toast, toastError } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { del, get, post, request } from "../lib/api"

export default function Tunnels() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [logsTarget, setLogsTarget] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    try {
      const out = await get("/api/frp/status")
      setStatus(out)
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const act = async (id, action, label) => {
    setBusyId(id + action)
    try {
      await post(`/api/frp/tunnels/${encodeURIComponent(id)}/${action}`)
      toast(label)
      await load()
    } catch (err) {
      toastError(err)
    } finally {
      setBusyId(null)
    }
  }

  const doDelete = (t) => {
    setConfirm({
      title: `删除隧道 · ${t.name}`,
      message: `隧道 ${t.name}（${t.provider}）将被停止并删除配置。`,
      danger: true,
      onOk: async () => {
        try {
          await del(`/api/frp/tunnels/${encodeURIComponent(t.id)}`)
          toast("隧道已删除")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const uploadBinary = async (file) => {
    try {
      const fd = new FormData()
      fd.append("file", file)
      const resp = await request("/api/frp/binary", { method: "POST", body: fd, raw: true })
      const json = await resp.json()
      if (json?.status !== 200) throw new Error(json?.data || `上传失败（HTTP ${resp.status}）`)
      toast(`frpc 已上传：${json.data.version || json.data.path}`)
      load()
    } catch (err) {
      toastError(err)
    } finally {
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const tunnels = status?.tunnels ?? []
  const binary = status?.binary

  return (
    <div>
      <PageHead
        eyebrow="TUNNELS"
        title="FRP 隧道"
        desc="把内网服务端口穿透到公网（openfrp / sakurafrp / 自建 frps）"
        actions={<Button variant="primary" onClick={() => setCreateOpen(true)}>+ 新建隧道</Button>}
      />

      {error && <ErrorCard error={error} retry={load} />}

      {/* frpc 二进制 */}
      <Card style={{ marginBottom: 12 }}>
        <CardContent style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span className={`dot ${binary?.present ? "run" : "stopx"}`} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontWeight: 600, fontSize: 12.5 }}>frpc 二进制</div>
            <div style={{ fontSize: 11.5, color: "var(--dim)", marginTop: 3 }}>
              {binary?.present ? `${binary.path}${binary.version ? ` · ${binary.version}` : ""}` : "未安装 —— 节点无法启动隧道"}
            </div>
          </div>
          <input ref={fileRef} type="file" hidden onChange={(e) => e.target.files[0] && uploadBinary(e.target.files[0])} />
          <Button size="sm" onClick={() => fileRef.current?.click()}>上传 frpc 二进制</Button>
        </CardContent>
      </Card>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead style={{ width: 110 }}>提供商</TableHead>
              <TableHead style={{ width: 90 }}>状态</TableHead>
              <TableHead>配置</TableHead>
              <TableHead style={{ width: 190, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {status === null ? (
              <TableRow><TableCell colSpan={5}><div className="empty"><Spinner /> 加载中…</div></TableCell></TableRow>
            ) : tunnels.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5}>
                  <Empty title="没有隧道" desc="点击右上角「新建隧道」把本机端口暴露到公网" />
                </TableCell>
              </TableRow>
            ) : (
              tunnels.map((t) => {
                const running = t.status === "running"
                const cfg = t.config ?? {}
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <div style={{ fontWeight: 600 }}>{t.name}</div>
                      <div className="mono-num" style={{ fontSize: 10.5, color: "var(--dim)" }}>{t.id.slice(0, 8)}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={t.provider === "self" ? "text-sky-400 bg-sky-400/10 border-sky-400/30" : "text-orange-400 bg-orange-400/10 border-orange-400/30"}>{t.provider}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className={`dot ${running ? "run" : t.status === "failed" ? "stopx" : "stop"}`} style={{ marginRight: 7, verticalAlign: -1 }} />
                      {t.status === "running" ? "运行中" : t.status === "failed" ? "失败" : "已停止"}
                    </TableCell>
                    <TableCell className="mono-num" style={{ fontSize: 11.5, color: "var(--muted)", maxWidth: 320, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.provider === "self"
                        ? `${cfg.serverAddr ?? ""}${cfg.serverPort ? `:${cfg.serverPort}` : ""}`
                        : `${cfg.node ?? ""} · ${cfg.localIP ?? "127.0.0.1"}:${cfg.localPort ?? ""} → ${cfg.remotePort ?? cfg.type ?? ""}`}
                    </TableCell>
                    <TableCell style={{ textAlign: "right" }}>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                        {running ? (
                          <Button size="xs" disabled={!!busyId} onClick={() => act(t.id, "stop", "已停止")}>停止</Button>
                        ) : (
                          <Button size="xs" variant="run" disabled={!!busyId || !binary?.present} onClick={() => act(t.id, "start", "已启动")}>启动</Button>
                        )}
                        <Button size="xs" variant="ghost" onClick={() => setLogsTarget(t)}>日志</Button>
                        <Button size="xs" variant="ghost" onClick={() => doDelete(t)}>删除</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </Card>

      {createOpen && <CreateTunnel onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); load() }} />}
      {logsTarget && <TunnelLogs t={logsTarget} onClose={() => setLogsTarget(null)} />}
      {confirm && (
        <Confirm title={confirm.title} message={confirm.message} danger confirmText="删除" onClose={() => setConfirm(null)} onConfirm={confirm.onOk} />
      )}
    </div>
  )
}

function CreateTunnel({ onClose, onDone }) {
  const [provider, setProvider] = useState("openfrp")
  const [name, setName] = useState("")
  const [node, setNode] = useState("")
  const [token, setToken] = useState("")
  const [user, setUser] = useState("")
  const [remoteName, setRemoteName] = useState("")
  const [localPort, setLocalPort] = useState("25565")
  const [remotePort, setRemotePort] = useState("")
  const [localIP, setLocalIP] = useState("127.0.0.1")
  const [type, setType] = useState("tcp")
  const [customDomains, setCustomDomains] = useState("")
  const [toml, setToml] = useState('serverAddr = "1.2.3.4"\nserverPort = 7000\nauth.token = "xxx"\n\n[[proxies]]\nname = "mc"\ntype = "tcp"\nlocalIP = "127.0.0.1"\nlocalPort = 25565\nremotePort = 25565\n')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!name.trim()) return toastError(new Error("隧道名称必填"))
    setBusy(true)
    try {
      let config
      if (provider === "self") {
        config = { toml }
      } else {
        config = { node: node.trim() }
        if (token.trim()) config.token = token.trim()
        if (user.trim()) config.user = user.trim()
        if (remoteName.trim()) config.name = remoteName.trim()
        config.localPort = Number(localPort) || 0
        if (remotePort.trim()) config.remotePort = Number(remotePort)
        config.localIP = localIP.trim() || "127.0.0.1"
        config.type = type
        if (customDomains.trim()) config.customDomains = customDomains.trim()
      }
      await post("/api/frp/tunnels", { name: name.trim(), provider, config })
      toast("隧道已创建并启动")
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="新建 FRP 隧道" onClose={onClose} width={620}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>{busy ? <Spinner size={12} /> : "创建并启动"}</Button></>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="隧道名称" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="MC 主服 25565" autoFocus />
          </Field>
          <Field label="提供商">
            <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
              <option value="openfrp">OpenFrp</option>
              <option value="sakura">SakuraFrp</option>
              <option value="self">自建 frps</option>
            </Select>
          </Field>
        </div>

        {provider === "self" ? (
          <Field label="frpc 配置（TOML）" hint="完整 frpc 配置内容">
            <textarea className="code-editor" style={{ minHeight: 200 }} value={toml} onChange={(e) => setToml(e.target.value)} spellCheck={false} />
          </Field>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label="节点" hint="如 cn-bj-bgp-1.natfrp.cloud / idea 编号">
                <Input value={node} onChange={(e) => setNode(e.target.value)} placeholder="cn-bj-bgp-1.natfrp.cloud" />
              </Field>
              <Field label="访问令牌 Token">
                <Input value={token} onChange={(e) => setToken(e.target.value)} type="password" />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label="用户标识（openfrp user）">
                <Input value={user} onChange={(e) => setUser(e.target.value)} />
              </Field>
              <Field label="隧道名（sakura name）">
                <Input value={remoteName} onChange={(e) => setRemoteName(e.target.value)} />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
              <Field label="本地地址">
                <Input value={localIP} onChange={(e) => setLocalIP(e.target.value)} placeholder="127.0.0.1" />
              </Field>
              <Field label="本地端口" required>
                <Input type="number" value={localPort} onChange={(e) => setLocalPort(e.target.value)} placeholder="25565" />
              </Field>
              <Field label="远端端口" hint="留空 = 自动分配">
                <Input type="number" value={remotePort} onChange={(e) => setRemotePort(e.target.value)} />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label="协议">
                <Select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="tcp">tcp</option>
                  <option value="udp">udp</option>
                  <option value="http">http</option>
                  <option value="https">https</option>
                </Select>
              </Field>
              <Field label="自定义域名" hint="http/https 隧道用，逗号分隔">
                <Input value={customDomains} onChange={(e) => setCustomDomains(e.target.value)} placeholder="mc.example.com" />
              </Field>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function TunnelLogs({ t, onClose }) {
  const [out, setOut] = useState(null)
  const load = useCallback(async () => {
    try {
      const d = await get(`/api/frp/tunnels/${encodeURIComponent(t.id)}/logs?tail=512`)
      setOut(String(d ?? ""))
    } catch (err) {
      setOut(`读取失败: ${err.message}`)
    }
  }, [t.id])

  useEffect(() => {
    load()
    const timer = setInterval(load, 3000)
    return () => clearInterval(timer)
  }, [load])

  return (
    <Modal title={`隧道日志 · ${t.name}`} onClose={onClose} width={720} footer={<Button onClick={onClose}>关闭</Button>}>
      <div className="term">
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: 420, minHeight: 200, whiteSpace: "pre-wrap", fontSize: 11.5 }}>
          {out === null ? <Spinner /> : out || "（无日志）"}
        </div>
      </div>
    </Modal>
  )
}
