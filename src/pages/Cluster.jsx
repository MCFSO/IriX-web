import { useCallback, useEffect, useRef, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Field, Input, Modal, PageHead, Spinner, toast, toastError } from "../components/ui"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { del, get, post, ticketUrl } from "../lib/api"
import { fmtSize, joinPath } from "../lib/format"
import { usePoll } from "../lib/hooks"

export default function Cluster() {
  const status = usePoll(() => get("/api/cluster/status"), 10000, [])
  const peers = usePoll(() => get("/api/cluster/peers"), 10000, [])
  const [transferOpen, setTransferOpen] = useState(false)
  const [job, setJob] = useState(null)

  useEffect(() => {
    if (!job?.jobId) return
    let alive = true
    const poll = async () => {
      try {
        const out = await get(`/api/cluster/transfer?jobId=${encodeURIComponent(job.jobId)}`)
        if (!alive) return
        setJob((j) => ({ ...j, ...out }))
        if (out.status === "done") toast(`同步完成（${fmtSize(out.bytes)}）`)
        if (out.status === "failed") toast("同步失败", "err")
        if (out.status === "running") setTimeout(poll, 1500)
      } catch (err) {
        if (alive) toastError(err)
      }
    }
    poll()
    return () => {
      alive = false
    }
  }, [job?.jobId])

  const s = status.data ?? {}
  const peerList = Array.isArray(peers.data) ? peers.data : s.peers ?? []

  return (
    <div>
      <PageHead
        eyebrow="CLUSTER"
        title="集群"
        desc={s.self ? `本节点 ${s.role === "monitor" ? "监控节点" : "工作节点"} · ${s.self.address ?? ""}` : "多机模式：节点间数据直传与自组织"}
        actions={
          <>
            <Button variant="ghost" onClick={() => status.refresh()}>刷新</Button>
            <Button variant="primary" onClick={() => setTransferOpen(true)}>拉取实例数据</Button>
          </>
        }
      />

      {(status.error || peers.error) && <ErrorCard error={status.error ?? peers.error} retry={status.refresh} />}

      {job && job.status === "running" && (
        <Card style={{ marginBottom: 12, borderColor: "rgba(232,161,92,0.4)" }}>
          <CardContent style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Spinner size={14} />
            <div style={{ fontSize: 12.5 }}>从源节点拉取实例数据中…</div>
            <div className="mono-num" style={{ marginLeft: "auto", color: "var(--dim)", fontSize: 11.5 }}>
              {fmtSize(job.bytes ?? 0)}
            </div>
          </CardContent>
        </Card>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 12 }}>
        {/* 对等节点 */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12 }}>对等节点</CardTitle>
            <Badge variant="outline">{peerList.length}</Badge>
          </CardHeader>
          {peerList.length === 0 ? (
            <Empty title="没有已登记的对等节点" desc="其他节点向本节点发送心跳（POST /api/cluster/heartbeat）后会自动登记" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>节点</TableHead>
                  <TableHead style={{ width: 80 }}>状态</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {peerList.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{p.id}</div>
                      <div className="mono-num" style={{ fontSize: 11, color: "var(--dim)" }}>{p.address}</div>
                    </TableCell>
                    <TableCell>
                      <span className={`dot ${p.available ? "run" : "stopx"}`} style={{ marginRight: 6, verticalAlign: -1 }} />
                      {p.available ? "可用" : "不可用"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* 同步区 */}
        <SyncArea />
      </div>

      {transferOpen && <TransferForm onClose={() => setTransferOpen(false)} onStarted={(jobId) => setJob({ jobId, status: "running", bytes: 0 })} />}
    </div>
  )
}

/* ============ 同步区浏览 ============ */

function SyncArea() {
  const [path, setPath] = useState("/mirrors")
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (p = path) => {
    try {
      const out = await get(`/api/cluster/files/list?path=${encodeURIComponent(p)}&page_size=200`)
      setData(out)
      setError(null)
    } catch (err) {
      setError(err)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path])

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const nav = (p) => {
    setPath(p)
    load(p)
  }

  const doDownload = async (item) => {
    try {
      const full = joinPath(path === "/mirrors" ? "/mirrors" : path, item.name)
      const ticket = await post("/api/cluster/files/download", { path: full })
      const url = ticketUrl(ticket.addr, `/download/${encodeURIComponent(ticket.password)}/${encodeURIComponent(item.name)}`)
      const a = document.createElement("a")
      a.href = url
      a.download = item.name
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (err) {
      toastError(err)
    }
  }

  const doUpload = async (file) => {
    setBusy(true)
    try {
      const ticket = await post("/api/cluster/files/upload", { upload_dir: path })
      const url = ticketUrl(ticket.addr, `/upload/${encodeURIComponent(ticket.password)}`)
      await new Promise((resolve, reject) => {
        const fd = new FormData()
        fd.append("file", file)
        const xhr = new XMLHttpRequest()
        xhr.open("POST", url)
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`上传失败（HTTP ${xhr.status}）`)))
        xhr.onerror = () => reject(new Error("上传失败：无法连接直连地址"))
        xhr.send(fd)
      })
      toast(`已上传 ${file.name}`)
      load(path)
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const doDelete = (item) => {
    const full = joinPath(path, item.name)
    setConfirm({
      title: `删除 · ${item.name}`,
      message: `从同步区删除 ${full}，不可恢复。`,
      danger: true,
      onOk: async () => {
        try {
          await del("/api/cluster/files", { body: { targets: [full] } })
          toast("已删除")
          setConfirm(null)
          load(path)
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const items = data?.items ?? []
  const missing = error && /cannot find|找不到|不存在|GetFileAttributesEx/i.test(String(error.message ?? error))

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="h-title" style={{ fontSize: 12 }}>同步区（/mirrors）</CardTitle>
        <div style={{ display: "flex", gap: 8 }}>
          <input ref={fileRef} type="file" hidden onChange={(e) => e.target.files[0] && doUpload(e.target.files[0])} />
          <Button size="xs" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? <Spinner size={11} /> : "↑ 上传"}</Button>
          <Button size="xs" variant="ghost" onClick={() => nav("/mirrors")}>回到根</Button>
        </div>
      </CardHeader>
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)", fontSize: 11.5, color: "var(--dim)" }} className="mono-num">
        {data?.absolutePath ?? path}
      </div>
      {missing ? (
        <Empty title="同步区尚未创建" desc="上传文件或由「拉取实例数据」任务首次写入后自动创建" action={<Button size="sm" onClick={load}>刷新</Button>} />
      ) : error ? (
        <CardContent><ErrorCard error={error} retry={() => load(path)} /></CardContent>
      ) : !data ? (
        <div className="empty"><Spinner /> 加载中…</div>
      ) : items.length === 0 ? (
        <Empty title="目录为空" desc="节点间直传（拉取实例数据）的结果会落在这里" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead style={{ width: 90 }}>大小</TableHead>
              <TableHead style={{ width: 130, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((it) => (
              <TableRow key={it.name}>
                <TableCell
                  style={{ cursor: it.type === 0 ? "pointer" : "default", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  onClick={() => it.type === 0 && nav(joinPath(path, it.name))}
                >
                  <span style={{ color: it.type === 0 ? "var(--brand)" : "var(--dim)", marginRight: 8 }}>{it.type === 0 ? "▸" : "·"}</span>
                  {it.name}
                </TableCell>
                <TableCell className="mono-num" style={{ fontSize: 11.5, color: "var(--dim)" }}>{it.type === 0 ? "—" : fmtSize(it.size)}</TableCell>
                <TableCell style={{ textAlign: "right" }}>
                  {it.type === 1 && (
                    <div style={{ display: "flex", gap: 5, justifyContent: "flex-end" }}>
                      <Button size="xs" variant="ghost" onClick={() => doDownload(it)}>下载</Button>
                      <Button size="xs" variant="ghost" onClick={() => doDelete(it)}>删除</Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {confirm && (
        <Confirm title={confirm.title} message={confirm.message} danger confirmText="删除" onClose={() => setConfirm(null)} onConfirm={confirm.onOk} />
      )}
    </Card>
  )
}

/* ============ 拉取实例数据 ============ */

function TransferForm({ onClose, onStarted }) {
  const [f, setF] = useState({ instanceId: "", address: "", apikey: "", uuid: "", dest: "" })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async () => {
    if (!f.instanceId.trim() || !f.address.trim() || !f.uuid.trim()) {
      return toastError(new Error("instanceId、源节点地址与源实例 uuid 必填"))
    }
    setBusy(true)
    try {
      const out = await post("/api/cluster/transfer", {
        instanceId: f.instanceId.trim(),
        source: { address: f.address.trim(), apikey: f.apikey.trim(), uuid: f.uuid.trim() },
        dest: f.dest.trim() || undefined,
      })
      toast("拉取任务已启动")
      onStarted(out.jobId)
      onClose()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="从对等节点拉取实例数据" onClose={onClose} width={560}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>{busy ? <Spinner size={12} /> : "开始拉取"}</Button></>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 12, color: "var(--dim)", lineHeight: 1.7 }}>
          节点会向源节点发起快照 → 下载 zip → 解压到本地同步区（节点间直传，本面板不代理字节）。
          内网源地址默认被拒，需节点以 <code style={{ color: "var(--info)" }}>-transfer-allow-cidr</code> 显式放行。
        </div>
        <Field label="集群实例 ID" required>
          <Input value={f.instanceId} onChange={(e) => set("instanceId", e.target.value)} placeholder="i-abcd" autoFocus />
        </Field>
        <Field label="源节点地址" required hint="http/https">
          <Input value={f.address} onChange={(e) => set("address", e.target.value)} placeholder="http://192.168.1.6:12346" />
        </Field>
        <Field label="源节点 apikey" hint="源节点开启了认证时必填">
          <Input value={f.apikey} onChange={(e) => set("apikey", e.target.value)} type="password" />
        </Field>
        <Field label="源实例 UUID" required>
          <Input value={f.uuid} onChange={(e) => set("uuid", e.target.value)} placeholder="源节点上实例的 uuid" />
        </Field>
        <Field label="目标目录" hint="本地同步区路径；留空 = 同步区根">
          <Input value={f.dest} onChange={(e) => set("dest", e.target.value)} placeholder="/mirrors/i-abcd" />
        </Field>
      </div>
    </Modal>
  )
}
