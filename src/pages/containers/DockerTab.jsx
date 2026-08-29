import { useCallback, useEffect, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Field, Input, Modal, Select, Spinner, Textarea, toast, toastError } from "../../components/ui"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { del, get, post } from "../../lib/api"
import { fmtSize } from "../../lib/format"

export default function DockerTab() {
  const [ps, setPs] = useState(null)
  const [images, setImages] = useState(null)
  const [volumes, setVolumes] = useState(null)
  const [networks, setNetworks] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [pullOpen, setPullOpen] = useState(false)
  const [buildOpen, setBuildOpen] = useState(false)
  const [detail, setDetail] = useState(null) // {mode: logs|exec|stats, id}
  const [confirm, setConfirm] = useState(null)
  const [limitsTarget, setLimitsTarget] = useState(null)

  const load = useCallback(async () => {
    try {
      const [p, im, v, n] = await Promise.all([
        get("/api/container/ps?all=1"),
        get("/api/image/list"),
        get("/api/volume/list"),
        get("/api/network/list"),
      ])
      setPs(Array.isArray(p) ? p : [])
      setImages(Array.isArray(im) ? im : [])
      setVolumes(Array.isArray(v) ? v : [])
      setNetworks(Array.isArray(n) ? n : [])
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
      await post(`/api/container/${encodeURIComponent(id)}/${action}`)
      toast(label)
      await load()
    } catch (err) {
      toastError(err)
    } finally {
      setBusyId(null)
    }
  }

  const doDelete = (c) => {
    setConfirm({
      title: `删除容器 · ${c.name}`,
      message: `容器 ${c.name}（${c.id}）及其可写层将被删除${c.state === "running" ? "（将强制停止）" : ""}。`,
      danger: true,
      onOk: async () => {
        try {
          await del(`/api/container/${encodeURIComponent(c.id)}?force=${c.state === "running" ? 1 : 0}`)
          toast("容器已删除")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const doClone = (c) => {
    setCloneTarget({ id: c.id, name: `${c.name.replace(/^\//, "")}-clone` })
  }
  const [cloneTarget, setCloneTarget] = useState(null)

  const doImageRemove = (img) => {
    setConfirm({
      title: "删除镜像",
      message: `将删除镜像 ${img.tags?.[0] ?? img.id}。`,
      danger: true,
      onOk: async () => {
        try {
          await del(`/api/image/${encodeURIComponent(img.tags?.[0] ?? img.id)}`)
          toast("镜像已删除")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const stateOf = (c) => c.state === "running"

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {error && <ErrorCard error={error} retry={load} />}

      {/* 容器 */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>容器</CardTitle>
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="xs" variant="ghost" onClick={load}>刷新</Button>
            <Button size="xs" variant="primary" onClick={() => setCreateOpen(true)}>+ 创建容器</Button>
          </div>
        </CardHeader>
        {ps === null ? (
          <div className="empty"><Spinner /> 加载中…</div>
        ) : ps.length === 0 ? (
          <Empty title="没有容器" desc="点击右上角创建容器" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>镜像</TableHead>
                <TableHead style={{ width: 160 }}>状态</TableHead>
                <TableHead>端口</TableHead>
                <TableHead style={{ width: 100 }}>重启策略</TableHead>
                <TableHead style={{ width: 300, textAlign: "right" }}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ps.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <span className={`dot ${stateOf(c) ? "run" : "stop"}`} style={{ marginRight: 8, verticalAlign: -1 }} />
                    {c.name.replace(/^\//, "")}
                    <div className="mono-num" style={{ fontSize: 10.5, color: "var(--dim)" }}>{c.id}</div>
                  </TableCell>
                  <TableCell style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11.5 }} title={c.image}>{c.image}</TableCell>
                  <TableCell style={{ fontSize: 11.5, color: stateOf(c) ? "var(--run)" : "var(--muted)" }}>{c.status}</TableCell>
                  <TableCell style={{ fontSize: 11 }}>
                    {(c.ports ?? []).map((p) => (
                      <div key={p} className="mono-num" style={{ color: "var(--dim)" }}>{p}</div>
                    ))}
                    {!c.ports?.length && <span style={{ color: "var(--dim)" }}>—</span>}
                  </TableCell>
                  <TableCell style={{ fontSize: 11.5, color: "var(--muted)" }}>{c.restartPolicy || "—"}</TableCell>
                  <TableCell style={{ textAlign: "right" }}>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      {stateOf(c) ? (
                        <>
                          <Button size="xs" disabled={!!busyId} onClick={() => act(c.id, "stop", "已停止")}>停止</Button>
                          <Button size="xs" disabled={!!busyId} onClick={() => act(c.id, "restart", "重启中")}>重启</Button>
                          <Button size="xs" variant="danger" disabled={!!busyId} onClick={() => act(c.id, "kill", "已强杀")}>强杀</Button>
                        </>
                      ) : (
                        <Button size="xs" variant="run" disabled={!!busyId} onClick={() => act(c.id, "start", "已启动")}>启动</Button>
                      )}
                      <Button size="xs" variant="ghost" onClick={() => setDetail({ mode: "logs", c })}>日志</Button>
                      <Button size="xs" variant="ghost" disabled={!stateOf(c)} onClick={() => setDetail({ mode: "exec", c })}>执行</Button>
                      <Button size="xs" variant="ghost" onClick={() => setDetail({ mode: "stats", c })}>统计</Button>
                      <Button size="xs" variant="ghost" onClick={() => doClone(c)}>克隆</Button>
                      <Button size="xs" variant="ghost" onClick={() => setLimitsTarget(c)}>限额</Button>
                      <Button size="xs" variant="ghost" onClick={() => doDelete(c)}>删除</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* 镜像 */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>镜像</CardTitle>
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="xs" variant="ghost" onClick={() => setPullOpen(true)}>拉取</Button>
            <Button size="xs" variant="ghost" onClick={() => setBuildOpen(true)}>构建</Button>
          </div>
        </CardHeader>
        {images === null ? (
          <div className="empty"><Spinner /> 加载中…</div>
        ) : images.length === 0 ? (
          <Empty title="没有镜像" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>镜像</TableHead>
                <TableHead style={{ width: 120 }}>大小</TableHead>
                <TableHead style={{ width: 190 }}>创建时间</TableHead>
                <TableHead style={{ width: 90, textAlign: "right" }}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {images.map((img) => (
                <TableRow key={img.id}>
                  <TableCell>
                    {(img.tags ?? []).map((t) => (
                      <div key={t} className="mono-num" style={{ fontSize: 12 }}>{t}</div>
                    ))}
                    {!img.tags?.length && <div className="mono-num" style={{ fontSize: 11.5, color: "var(--dim)" }}>{img.id}</div>}
                  </TableCell>
                  <TableCell className="mono-num" style={{ color: "var(--dim)" }}>{fmtSize(img.sizeBytes)}</TableCell>
                  <TableCell style={{ fontSize: 11.5, color: "var(--dim)" }}>{img.createdAt ? new Date(img.createdAt).toLocaleString("zh-CN", { hour12: false }) : "—"}</TableCell>
                  <TableCell style={{ textAlign: "right" }}>
                    <Button size="xs" variant="ghost" onClick={() => doImageRemove(img)}>删除</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {/* 卷 */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12 }}>数据卷</CardTitle>
            <Badge variant="outline">{volumes?.length ?? 0}</Badge>
          </CardHeader>
          {volumes === null ? (
            <div className="empty"><Spinner /></div>
          ) : volumes.length === 0 ? (
            <Empty title="没有卷" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead style={{ width: 90 }}>驱动</TableHead>
                  <TableHead style={{ width: 60, textAlign: "right" }}>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {volumes.map((v) => (
                  <TableRow key={v.name}>
                    <TableCell title={v.mountpoint}>
                      <span className="mono-num" style={{ fontSize: 12 }}>{v.name}</span>
                      <div style={{ fontSize: 10.5, color: "var(--dim)", maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.mountpoint}</div>
                    </TableCell>
                    <TableCell style={{ fontSize: 11.5, color: "var(--muted)" }}>{v.driver}</TableCell>
                    <TableCell style={{ textAlign: "right" }}>
                      <Button size="xs" variant="ghost" onClick={() => del(`/api/volume/${encodeURIComponent(v.name)}`).then(() => { toast("卷已删除"); load() }).catch(toastError)}>删除</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        {/* 网络 */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="h-title" style={{ fontSize: 12 }}>网络</CardTitle>
            <Badge variant="outline">{networks?.length ?? 0}</Badge>
          </CardHeader>
          {networks === null ? (
            <div className="empty"><Spinner /></div>
          ) : networks.length === 0 ? (
            <Empty title="没有网络" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead style={{ width: 90 }}>驱动</TableHead>
                  <TableHead>子网</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {networks.map((n) => (
                  <TableRow key={n.name}>
                    <TableCell className="mono-num" style={{ fontSize: 12 }}>{n.name}</TableCell>
                    <TableCell style={{ fontSize: 11.5, color: "var(--muted)" }}>{n.driver}</TableCell>
                    <TableCell className="mono-num" style={{ fontSize: 11.5, color: "var(--dim)" }}>{n.subnet || "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      {createOpen && <CreateContainer onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); load() }} />}
      {pullOpen && <PullImage onClose={() => setPullOpen(false)} onDone={() => { setPullOpen(false); load() }} />}
      {buildOpen && <BuildImage onClose={() => setBuildOpen(false)} onDone={() => { setBuildOpen(false); load() }} />}
      {detail && <ContainerDetail mode={detail.mode} c={detail.c} onClose={() => setDetail(null)} />}
      {limitsTarget && <SetLimits c={limitsTarget} onClose={() => setLimitsTarget(null)} onDone={() => { setLimitsTarget(null); load() }} />}
      {cloneTarget && (
        <Modal title={`克隆容器 · ${cloneTarget.name}`} onClose={() => setCloneTarget(null)} width={420}
          footer={<><Button onClick={() => setCloneTarget(null)}>取消</Button><Button variant="primary" onClick={async () => {
            try {
              await post(`/api/container/${encodeURIComponent(cloneTarget.id)}/clone`, { name: cloneTarget.name })
              toast("克隆完成")
              setCloneTarget(null)
              load()
            } catch (err) { toastError(err) }
          }}>克隆</Button></>}
        >
          <Field label="新容器名">
            <Input value={cloneTarget.name} onChange={(e) => setCloneTarget((x) => ({ ...x, name: e.target.value }))} autoFocus />
          </Field>
        </Modal>
      )}
      {confirm && (
        <Confirm title={confirm.title} message={confirm.message} danger={confirm.danger} confirmText="确认" onClose={() => setConfirm(null)} onConfirm={confirm.onOk} />
      )}
    </div>
  )
}

/* ============ 创建容器 ============ */

function CreateContainer({ onClose, onDone }) {
  const [f, setF] = useState({ name: "", image: "", command: "", workdir: "", ports: "", volumes: "", env: "", restartPolicy: "", memoryLimitMb: "", cpus: "", diskLimitMb: "" })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async () => {
    if (!f.image.trim()) return toastError(new Error("镜像名必填"))
    setBusy(true)
    try {
      const env = {}
      for (const line of f.env.split("\n")) {
        const i = line.indexOf("=")
        if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
      }
      await post("/api/container/create", {
        name: f.name.trim() || undefined,
        image: f.image.trim(),
        command: f.command.trim() || undefined,
        workdir: f.workdir.trim() || undefined,
        ports: f.ports.split(/[\n,]/).map((s) => s.trim()).filter(Boolean),
        volumes: f.volumes.split(/[\n,]/).map((s) => s.trim()).filter(Boolean),
        env: Object.keys(env).length ? env : undefined,
        restartPolicy: f.restartPolicy || undefined,
        memoryLimitMb: Number(f.memoryLimitMb) || 0,
        cpus: Number(f.cpus) || 0,
        diskLimitMb: Number(f.diskLimitMb) || 0,
      })
      toast("容器已创建（未启动）")
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="创建容器" onClose={onClose} width={620}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>{busy ? <Spinner size={12} /> : "创建"}</Button></>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="镜像" required hint="如 itzg/minecraft-server:latest">
            <Input value={f.image} onChange={(e) => set("image", e.target.value)} placeholder="itzg/minecraft-server:latest" autoFocus />
          </Field>
          <Field label="容器名" hint="留空由 docker 自动命名">
            <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="mc-server" />
          </Field>
        </div>
        <Field label="启动命令" hint="按空格/引号拆分参数执行（非 shell，管道不生效）">
          <Input value={f.command} onChange={(e) => set("command", e.target.value)} placeholder="java -Xmx2G -jar server.jar nogui" />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="端口映射" hint="每行一个，原样传给 -p">
            <Textarea value={f.ports} onChange={(e) => set("ports", e.target.value)} placeholder={"25565:25565\n19132:19132/udp"} />
          </Field>
          <Field label="卷映射" hint="每行一个 宿主机:容器内">
            <Textarea value={f.volumes} onChange={(e) => set("volumes", e.target.value)} placeholder={"/data/mc:/data"} />
          </Field>
        </div>
        <Field label="环境变量" hint="每行一个 KEY=VALUE">
          <Textarea value={f.env} onChange={(e) => set("env", e.target.value)} placeholder={"EULA=TRUE\nMEMORY=2G"} />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12 }}>
          <Field label="重启策略">
            <Select value={f.restartPolicy} onChange={(e) => set("restartPolicy", e.target.value)}>
              <option value="">默认</option>
              <option value="no">no</option>
              <option value="always">always</option>
              <option value="unless-stopped">unless-stopped</option>
              <option value="on-failure">on-failure</option>
            </Select>
          </Field>
          <Field label="内存上限 MB"><Input type="number" value={f.memoryLimitMb} onChange={(e) => set("memoryLimitMb", e.target.value)} placeholder="4096" /></Field>
          <Field label="CPU 核数"><Input type="number" step="0.5" value={f.cpus} onChange={(e) => set("cpus", e.target.value)} placeholder="4" /></Field>
          <Field label="磁盘上限 MB"><Input type="number" value={f.diskLimitMb} onChange={(e) => set("diskLimitMb", e.target.value)} placeholder="20480" /></Field>
        </div>
        <Field label="工作目录">
          <Input value={f.workdir} onChange={(e) => set("workdir", e.target.value)} placeholder="/data" />
        </Field>
      </div>
    </Modal>
  )
}

/* ============ 拉取镜像 ============ */

function PullImage({ onClose, onDone }) {
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      await post("/api/image/pull", { name: name.trim() }, { timeoutMs: 60 * 60 * 1000 })
      toast(`镜像 ${name.trim()} 拉取完成`)
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="拉取镜像" onClose={onClose} width={440}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy || !name.trim()}>{busy ? <Spinner size={12} /> : "拉取"}</Button></>}
    >
      <Field label="镜像名" hint="同步等待，最长 10 分钟">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="itzg/minecraft-server:latest" autoFocus onKeyDown={(e) => e.key === "Enter" && submit()} />
      </Field>
    </Modal>
  )
}

/* ============ 构建镜像 ============ */

function BuildImage({ onClose, onDone }) {
  const [f, setF] = useState({ name: "", tag: "latest", dockerfile: "FROM alpine:latest" })
  const [job, setJob] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!job?.jobId) return
    let alive = true
    const poll = async () => {
      try {
        const out = await get(`/api/image/build-progress?jobId=${encodeURIComponent(job.jobId)}`)
        if (!alive) return
        setJob((j) => ({ ...j, ...out }))
        if (out.status === "done") toast("镜像构建完成")
        if (out.status === "failed") toast("镜像构建失败", "err")
        if (out.status === "building") setTimeout(poll, 1500)
      } catch (err) {
        if (alive) toastError(err)
      }
    }
    poll()
    return () => { alive = false }
  }, [job?.jobId])

  const submit = async () => {
    setBusy(true)
    try {
      const out = await post("/api/image/build", { name: f.name.trim(), tag: f.tag.trim() || "latest", dockerfile: f.dockerfile })
      setJob({ jobId: out.jobId, status: "building", log: [] })
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const done = job && (job.status === "done" || job.status === "failed")

  return (
    <Modal title="构建镜像" onClose={onClose} width={640}
      footer={
        <>
          {done && <Button variant="ghost" onClick={onDone}>完成</Button>}
          <Button onClick={onClose}>关闭</Button>
          {!job && <Button variant="primary" onClick={submit} disabled={busy || !f.name.trim()}>{busy ? <Spinner size={12} /> : "开始构建"}</Button>}
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
          <Field label="镜像名" required>
            <Input value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder="my-image" />
          </Field>
          <Field label="Tag">
            <Input value={f.tag} onChange={(e) => setF((x) => ({ ...x, tag: e.target.value }))} placeholder="latest" />
          </Field>
        </div>
        {!job && (
          <Field label="Dockerfile">
            <textarea className="code-editor" style={{ minHeight: 160 }} value={f.dockerfile} onChange={(e) => setF((x) => ({ ...x, dockerfile: e.target.value }))} spellCheck={false} />
          </Field>
        )}
        {job && (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 12 }}>
              <span className={`dot ${job.status === "building" ? "busy" : job.status === "done" ? "run" : "stopx"}`} />
              {job.status === "building" ? "构建中…" : job.status === "done" ? `构建完成：${job.image ?? f.name}:${f.tag}` : "构建失败"}
            </div>
            <div className="term">
              <div className="term-lines" style={{ padding: "8px 10px", maxHeight: 300, fontSize: 11.5 }}>
                {(job.log ?? []).map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

/* ============ 容器详情（日志/执行/统计） ============ */

function ContainerDetail({ mode, c, onClose }) {
  const [out, setOut] = useState(null)
  const [cmd, setCmd] = useState("")
  const [busy, setBusy] = useState(false)
  const [poll, setPoll] = useState(false)

  const loadLogs = useCallback(async () => {
    const data = await get(`/api/container/${encodeURIComponent(c.id)}/logs?tail=300`)
    setOut(String(data ?? ""))
  }, [c.id])

  useEffect(() => {
    if (mode === "logs") {
      loadLogs().catch((e) => setOut(`读取日志失败: ${e.message}`))
    } else if (mode === "stats") {
      const tick = async () => {
        try {
          const s = await get(`/api/container/${encodeURIComponent(c.id)}/stats`)
          setOut(
            `CPU:      ${Number(s.cpuPercent ?? 0).toFixed(2)}%\n内存:     ${fmtSize(s.memoryBytes)} / ${fmtSize(s.memoryLimitBytes)}\n网络接收: ${fmtSize(s.netRxBytes)}\n网络发送: ${fmtSize(s.netTxBytes)}`,
          )
        } catch (e) {
          setOut(`读取统计失败: ${e.message}`)
        }
      }
      tick()
      setPoll(true)
    }
  }, [mode, c.id, loadLogs])

  useEffect(() => {
    if (!poll) return
    const t = setInterval(async () => {
      try {
        const s = await get(`/api/container/${encodeURIComponent(c.id)}/stats`)
        setOut(
          `CPU:      ${Number(s.cpuPercent ?? 0).toFixed(2)}%\n内存:     ${fmtSize(s.memoryBytes)} / ${fmtSize(s.memoryLimitBytes)}\n网络接收: ${fmtSize(s.netRxBytes)}\n网络发送: ${fmtSize(s.netTxBytes)}`,
        )
      } catch {
        /* ignore */
      }
    }, 2000)
    return () => clearInterval(t)
  }, [poll, c.id])

  const exec = async () => {
    setBusy(true)
    try {
      const data = await post(`/api/container/${encodeURIComponent(c.id)}/exec`, { command: cmd })
      setOut(String(data ?? ""))
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`${mode === "logs" ? "日志" : mode === "exec" ? "执行命令" : "统计"} · ${c.name.replace(/^\//, "")}`} onClose={onClose} width={720}
      footer={mode === "exec" ? <><Button onClick={onClose}>关闭</Button><Button variant="primary" onClick={exec} disabled={busy}>{busy ? <Spinner size={12} /> : "执行"}</Button></> : <Button onClick={onClose}>关闭</Button>}
    >
      {mode === "exec" && (
        <Field label="命令（sh -c 语义）" hint="">
          <Input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="ls -la /data" autoFocus onKeyDown={(e) => e.key === "Enter" && exec()} />
        </Field>
      )}
      <div className="term" style={{ marginTop: mode === "exec" ? 12 : 0 }}>
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: 420, minHeight: 180, whiteSpace: "pre-wrap" }}>
          {out === null ? <Spinner /> : out || "（无输出）"}
        </div>
      </div>
    </Modal>
  )
}

/* ============ 限额 ============ */

function SetLimits({ c, onClose, onDone }) {
  const [memoryMb, setMemoryMb] = useState("")
  const [cpus, setCpus] = useState("")
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      await post(`/api/container/${encodeURIComponent(c.id)}/limits`, {
        memoryMb: Number(memoryMb) || 0,
        cpus: Number(cpus) || 0,
      })
      toast("资源限额已更新")
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={`调整限额 · ${c.name.replace(/^\//, "")}`} onClose={onClose} width={420}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>应用</Button></>}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="内存上限 MB" hint="0 = 不限制">
          <Input type="number" value={memoryMb} onChange={(e) => setMemoryMb(e.target.value)} placeholder="8192" />
        </Field>
        <Field label="CPU 核数" hint="0 = 不限制">
          <Input type="number" step="0.5" value={cpus} onChange={(e) => setCpus(e.target.value)} placeholder="6" />
        </Field>
      </div>
    </Modal>
  )
}
