import { useCallback, useEffect, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Field, Input, Modal, Select, Spinner, Textarea, toast, toastError } from "../../components/ui"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { del, get, post } from "../../lib/api"
import { fmtSize } from "../../lib/format"

export default function BastilleTab() {
  const [releases, setReleases] = useState(null)
  const [jails, setJails] = useState(null)
  const [rdr, setRdr] = useState(null)
  const [error, setError] = useState(null)
  const [busyName, setBusyName] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [bootstrapOpen, setBootstrapOpen] = useState(false)
  const [rdrOpen, setRdrOpen] = useState(false)
  const [consoleTarget, setConsoleTarget] = useState(null)
  const [cmdTarget, setCmdTarget] = useState(null)
  const [confirm, setConfirm] = useState(null)

  const load = useCallback(async () => {
    try {
      const [rel, j, r] = await Promise.all([
        get("/api/bastille/releases"),
        get("/api/bastille/jails"),
        get("/api/bastille/rdr"),
      ])
      setReleases(Array.isArray(rel) ? rel : [])
      setJails(Array.isArray(j) ? j : [])
      setRdr(Array.isArray(r) ? r : [])
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const act = async (name, action, label) => {
    setBusyName(name + action)
    try {
      await post(`/api/bastille/jails/${encodeURIComponent(name)}/${action}`)
      toast(label)
      await load()
    } catch (err) {
      toastError(err)
    } finally {
      setBusyName(null)
    }
  }

  const doDestroy = (j) => {
    setConfirm({
      title: `销毁 jail · ${j.name}`,
      message: `jail ${j.name} 及其全部数据将被销毁${j.state === "running" ? "（运行中将强制停止）" : ""}，不可恢复。`,
      danger: true,
      onOk: async () => {
        try {
          await post(`/api/bastille/jails/${encodeURIComponent(j.name)}/destroy?force=${j.state === "running" ? 1 : 0}`)
          toast("jail 已销毁")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const doRdrDelete = (r) => {
    setConfirm({
      title: "删除端口转发",
      message: `${r.proto} ${r.hostPort} → ${r.jail}:${r.jailPort}`,
      danger: true,
      onOk: async () => {
        try {
          await del("/api/bastille/rdr", { body: r })
          toast("端口转发已删除")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {error && <ErrorCard error={error} retry={load} />}

      {/* 发行版 */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>发行版（bootstrap）</CardTitle>
          <Button size="xs" variant="primary" onClick={() => setBootstrapOpen(true)}>+ Bootstrap</Button>
        </CardHeader>
        {releases === null ? (
          <div className="empty"><Spinner /> 加载中…</div>
        ) : releases.length === 0 ? (
          <Empty title="还没有 bootstrap 发行版" desc="创建 jail 前需要先 bootstrap 一个 FreeBSD 发行版（如 14.2-RELEASE）" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>发行版</TableHead>
                <TableHead style={{ width: 140 }}>大小</TableHead>
                <TableHead style={{ width: 190 }}>时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {releases.map((r) => (
                <TableRow key={r.name}>
                  <TableCell className="mono-num">{r.name}</TableCell>
                  <TableCell className="mono-num" style={{ color: "var(--dim)" }}>{fmtSize(r.sizeBytes)}</TableCell>
                  <TableCell style={{ fontSize: 11.5, color: "var(--dim)" }}>{r.createdAt}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* jail */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>Jails</CardTitle>
          <Button size="xs" variant="primary" onClick={() => setCreateOpen(true)}>+ 创建 jail</Button>
        </CardHeader>
        {jails === null ? (
          <div className="empty"><Spinner /> 加载中…</div>
        ) : jails.length === 0 ? (
          <Empty title="没有 jail" desc="先 bootstrap 发行版，再创建 jail" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>发行版</TableHead>
                <TableHead style={{ width: 90 }}>状态</TableHead>
                <TableHead>端口转发</TableHead>
                <TableHead style={{ width: 300, textAlign: "right" }}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jails.map((j) => {
                const up = /up/i.test(j.status ?? "")
                return (
                  <TableRow key={j.name}>
                    <TableCell className="mono-num" style={{ fontWeight: 600 }}>{j.name}</TableCell>
                    <TableCell style={{ fontSize: 11.5, color: "var(--muted)" }} className="mono-num">{j.release || "—"}</TableCell>
                    <TableCell>
                      <span className={`dot ${up ? "run" : "stop"}`} style={{ marginRight: 7, verticalAlign: -1 }} />
                      {j.status}
                    </TableCell>
                    <TableCell style={{ fontSize: 11 }}>
                      {(j.ports ?? []).map((p) => (
                        <div key={p} className="mono-num" style={{ color: "var(--dim)" }}>{p}</div>
                      ))}
                      {!j.ports?.length && <span style={{ color: "var(--dim)" }}>—</span>}
                    </TableCell>
                    <TableCell style={{ textAlign: "right" }}>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                        {up ? (
                          <>
                            <Button size="xs" disabled={!!busyName} onClick={() => act(j.name, "stop", "已停止")}>停止</Button>
                            <Button size="xs" disabled={!!busyName} onClick={() => act(j.name, "restart", "重启中")}>重启</Button>
                          </>
                        ) : (
                          <Button size="xs" variant="run" disabled={!!busyName} onClick={() => act(j.name, "start", "已启动")}>启动</Button>
                        )}
                        <Button size="xs" variant="ghost" onClick={() => setConsoleTarget(j)}>控制台</Button>
                        <Button size="xs" variant="ghost" onClick={() => setCmdTarget(j)}>执行</Button>
                        <Button size="xs" variant="ghost" onClick={() => doDestroy(j)}>销毁</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* 端口转发 */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>端口转发（PF rdr）</CardTitle>
          <Button size="xs" variant="primary" onClick={() => setRdrOpen(true)}>+ 添加转发</Button>
        </CardHeader>
        {rdr === null ? (
          <div className="empty"><Spinner /></div>
        ) : rdr.length === 0 ? (
          <Empty title="没有端口转发" desc="需要先初始化 PF 防火墙（bastille setup firewall）" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Jail</TableHead>
                <TableHead style={{ width: 90 }}>协议</TableHead>
                <TableHead style={{ width: 120 }}>宿主端口</TableHead>
                <TableHead style={{ width: 120 }}>Jail 端口</TableHead>
                <TableHead style={{ width: 70, textAlign: "right" }}>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rdr.map((r) => (
                <TableRow key={`${r.jail}-${r.proto}-${r.hostPort}-${r.jailPort}`}>
                  <TableCell className="mono-num">{r.jail}</TableCell>
                  <TableCell style={{ color: "var(--muted)" }}>{r.proto}</TableCell>
                  <TableCell className="mono-num">{r.hostPort}</TableCell>
                  <TableCell className="mono-num">{r.jailPort}</TableCell>
                  <TableCell style={{ textAlign: "right" }}>
                    <Button size="xs" variant="ghost" onClick={() => doRdrDelete(r)}>删除</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {createOpen && <CreateJail releases={releases ?? []} onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); load() }} />}
      {bootstrapOpen && <Bootstrap onClose={() => setBootstrapOpen(false)} onDone={() => { setBootstrapOpen(false); load() }} />}
      {rdrOpen && <RdrForm jails={jails ?? []} onClose={() => setRdrOpen(false)} onDone={() => { setRdrOpen(false); load() }} />}
      {consoleTarget && <JailConsole j={consoleTarget} onClose={() => setConsoleTarget(null)} />}
      {cmdTarget && <JailCmd j={cmdTarget} onClose={() => setCmdTarget(null)} />}
      {confirm && (
        <Confirm title={confirm.title} message={confirm.message} danger={confirm.danger} confirmText="确认" onClose={() => setConfirm(null)} onConfirm={confirm.onOk} />
      )}
    </div>
  )
}

/* ============ Bootstrap ============ */

function Bootstrap({ onClose, onDone }) {
  const [release, setRelease] = useState("14.2-RELEASE")
  const [job, setJob] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!job?.jobId) return
    let alive = true
    const poll = async () => {
      try {
        const out = await get(`/api/bastille/jobs/${encodeURIComponent(job.jobId)}`)
        if (!alive) return
        setJob((j) => ({ ...j, ...out }))
        if (out.status === "done") toast("bootstrap 完成")
        if (out.status === "failed") toast("bootstrap 失败", "err")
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
      const out = await post("/api/bastille/bootstrap", { release })
      setJob({ jobId: out.jobId, status: "building", log: [] })
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const done = job && (job.status === "done" || job.status === "failed")

  return (
    <Modal title="Bootstrap 发行版" onClose={onClose} width={640}
      footer={
        <>
          {done && <Button variant="ghost" onClick={onDone}>完成</Button>}
          <Button onClick={onClose}>关闭</Button>
          {!job && <Button variant="primary" onClick={submit} disabled={busy || !release.trim()}>开始</Button>}
        </>
      }
    >
      {!job ? (
        <Field label="发行版名" hint="如 14.2-RELEASE（耗时较长，视网络而定）">
          <Input value={release} onChange={(e) => setRelease(e.target.value)} autoFocus />
        </Field>
      ) : (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 12 }}>
            <span className={`dot ${job.status === "building" ? "busy" : job.status === "done" ? "run" : "stopx"}`} />
            {job.status === "building" ? "进行中…" : job.status === "done" ? "完成" : "失败"}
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
    </Modal>
  )
}

/* ============ 创建 jail ============ */

function CreateJail({ releases, onClose, onDone }) {
  const [f, setF] = useState({ name: "", release: releases[0]?.name ?? "", ip: "", type: "thin", vnet: "none", volumes: "", workdir: "", memoryLimitMb: "", cpus: "", diskLimitMb: "" })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async () => {
    if (!f.name.trim()) return toastError(new Error("jail 名必填（须含字母）"))
    setBusy(true)
    try {
      await post("/api/bastille/jails/create", {
        name: f.name.trim(),
        release: f.release || undefined,
        ip: f.ip.trim() || undefined,
        type: f.type,
        vnet: f.vnet,
        volumes: f.volumes.split(/[\n,]/).map((s) => s.trim()).filter(Boolean),
        workdir: f.workdir.trim() || undefined,
        memoryLimitMb: Number(f.memoryLimitMb) || 0,
        cpus: Number(f.cpus) || 0,
        diskLimitMb: Number(f.diskLimitMb) || 0,
      })
      toast("jail 已创建")
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="创建 jail" onClose={onClose} width={620}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>{busy ? <Spinner size={12} /> : "创建"}</Button></>}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="名称" required hint="不能是纯数字">
            <Input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="mc-jail" autoFocus />
          </Field>
          <Field label="发行版" hint="type=empty 时可留空">
            <Select value={f.release} onChange={(e) => set("release", e.target.value)}>
              <option value="">（无）</option>
              {releases.map((r) => (
                <option key={r.name} value={r.name}>{r.name}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <Field label="类型">
            <Select value={f.type} onChange={(e) => set("type", e.target.value)}>
              <option value="thin">thin</option>
              <option value="thick">thick</option>
              <option value="clone">clone</option>
              <option value="empty">empty</option>
              <option value="linux">linux</option>
            </Select>
          </Field>
          <Field label="网络模式">
            <Select value={f.vnet} onChange={(e) => set("vnet", e.target.value)}>
              <option value="none">none</option>
              <option value="vnet">vnet</option>
              <option value="bridge">bridge</option>
            </Select>
          </Field>
          <Field label="IP" hint="VNET 模式须含掩码，如 10.0.0.2/24">
            <Input value={f.ip} onChange={(e) => set("ip", e.target.value)} placeholder="10.0.0.2/24" />
          </Field>
        </div>
        <Field label="挂载" hint="每行一个 宿主机:jail内">
          <Textarea value={f.volumes} onChange={(e) => set("volumes", e.target.value)} placeholder={"/data/mc:/data"} />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <Field label="内存上限 MB"><Input type="number" value={f.memoryLimitMb} onChange={(e) => set("memoryLimitMb", e.target.value)} placeholder="4096" /></Field>
          <Field label="CPU 核数"><Input type="number" value={f.cpus} onChange={(e) => set("cpus", e.target.value)} placeholder="4" /></Field>
          <Field label="磁盘配额 MB"><Input type="number" value={f.diskLimitMb} onChange={(e) => set("diskLimitMb", e.target.value)} placeholder="20480" /></Field>
        </div>
        <Field label="工作目录">
          <Input value={f.workdir} onChange={(e) => set("workdir", e.target.value)} placeholder="/data" />
        </Field>
      </div>
    </Modal>
  )
}

/* ============ 端口转发 ============ */

function RdrForm({ jails, onClose, onDone }) {
  const [f, setF] = useState({ jail: jails[0]?.name ?? "", proto: "tcp", hostPort: "", jailPort: "" })
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async () => {
    setBusy(true)
    try {
      await post("/api/bastille/rdr", { ...f, hostPort: Number(f.hostPort), jailPort: Number(f.jailPort) })
      toast("端口转发已添加")
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="添加端口转发" onClose={onClose} width={440}
      footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit} disabled={busy}>添加</Button></>}
    >
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Jail">
          <Select value={f.jail} onChange={(e) => set("jail", e.target.value)}>
            {jails.map((j) => (
              <option key={j.name} value={j.name}>{j.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="协议">
          <Select value={f.proto} onChange={(e) => set("proto", e.target.value)}>
            <option value="tcp">tcp</option>
            <option value="udp">udp</option>
          </Select>
        </Field>
        <Field label="宿主端口">
          <Input type="number" value={f.hostPort} onChange={(e) => set("hostPort", e.target.value)} placeholder="25565" />
        </Field>
        <Field label="Jail 端口">
          <Input type="number" value={f.jailPort} onChange={(e) => set("jailPort", e.target.value)} placeholder="25565" />
        </Field>
      </div>
    </Modal>
  )
}

/* ============ 控制台 / 执行 ============ */

function JailConsole({ j, onClose }) {
  const [out, setOut] = useState(null)
  useEffect(() => {
    get(`/api/bastille/jails/${encodeURIComponent(j.name)}/console?tail=300`)
      .then((d) => setOut(String(d ?? "")))
      .catch((e) => setOut(`读取失败: ${e.message}`))
  }, [j.name])
  return (
    <Modal title={`控制台 · ${j.name}`} onClose={onClose} width={720} footer={<Button onClick={onClose}>关闭</Button>}>
      <div className="term">
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: 420, minHeight: 200, whiteSpace: "pre-wrap" }}>
          {out === null ? <Spinner /> : out || "（无输出）"}
        </div>
      </div>
    </Modal>
  )
}

function JailCmd({ j, onClose }) {
  const [cmd, setCmd] = useState("")
  const [out, setOut] = useState(null)
  const [busy, setBusy] = useState(false)
  const exec = async () => {
    setBusy(true)
    try {
      const d = await post(`/api/bastille/jails/${encodeURIComponent(j.name)}/cmd`, { command: cmd })
      setOut(String(d ?? ""))
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={`执行命令 · ${j.name}`} onClose={onClose} width={720}
      footer={<><Button onClick={onClose}>关闭</Button><Button variant="primary" onClick={exec} disabled={busy}>{busy ? <Spinner size={12} /> : "执行"}</Button></>}
    >
      <Field label="命令（sh -c 语义）">
        <Input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="java -version" autoFocus onKeyDown={(e) => e.key === "Enter" && exec()} />
      </Field>
      <div className="term" style={{ marginTop: 12 }}>
        <div className="term-lines" style={{ padding: "10px 12px", maxHeight: 360, minHeight: 140, whiteSpace: "pre-wrap" }}>
          {out === null ? <span style={{ color: "var(--dim)" }}>（执行后显示输出）</span> : out || "（无输出）"}
        </div>
      </div>
    </Modal>
  )
}
