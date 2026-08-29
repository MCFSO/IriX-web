import { useMemo, useState } from "react"
import { usePanel, Button, ErrorCard, Modal, PageHead, StatusBadge, toast, toastError, Field, Input, Select } from "../components/ui"
import { Card } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import InstanceForm from "../components/InstanceForm"
import { useRoute } from "../lib/router"
import { del, get, post, put } from "../lib/api"
import { fmtSize, fmtTime } from "../lib/format"

export default function Instances() {
  const { instances, nodeError, refresh } = usePanel()
  const { navigate } = useRoute()
  const [keyword, setKeyword] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [pending, setPending] = useState({}) // uuid → action
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(null) // instance detail object
  const [deleting, setDeleting] = useState(null) // instance
  const [importing, setImporting] = useState(false)
  const [deleteFiles, setDeleteFiles] = useState(false)
  const [busy, setBusy] = useState(false)

  const list = useMemo(() => {
    let items = Array.isArray(instances) ? instances : []
    const kw = keyword.trim().toLowerCase()
    if (kw) items = items.filter((i) => (i.config?.nickname || "").toLowerCase().includes(kw) || i.instanceUuid.includes(kw))
    if (statusFilter !== "") items = items.filter((i) => String(i.status) === statusFilter)
    return items
  }, [instances, keyword, statusFilter])

  const act = async (uuid, action, label) => {
    setPending((p) => ({ ...p, [uuid]: action }))
    try {
      await get(`/api/protected_instance/${action}?uuid=${encodeURIComponent(uuid)}`)
      toast(label)
      await refresh()
    } catch (err) {
      toastError(err)
    } finally {
      setPending((p) => {
        const n = { ...p }
        delete n[uuid]
        return n
      })
    }
  }

  const doCreate = async (payload) => {
    setBusy(true)
    try {
      await post("/api/instance", payload)
      toast("实例已创建")
      setCreating(false)
      await refresh()
    } catch (err) {
      toastError(err)
      throw err
    } finally {
      setBusy(false)
    }
  }

  const doUpdate = async (payload) => {
    setBusy(true)
    try {
      await put(`/api/instance?uuid=${encodeURIComponent(editing.instanceUuid)}`, payload)
      toast("配置已更新")
      setEditing(null)
      await refresh()
    } catch (err) {
      toastError(err)
      throw err
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    setBusy(true)
    try {
      await del("/api/instance", { body: { uuids: [deleting.instanceUuid], deleteFile: deleteFiles } })
      toast("实例已删除")
      setDeleting(null)
      await refresh()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doImport = async () => {
    setBusy(true)
    try {
      const res = await post("/api/instance/import", { path: importPath, nickname: importName })
      toast("导入成功")
      setImporting(false)
      await refresh()
      navigate(`/instances/${res.instanceUuid}`)
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const [importPath, setImportPath] = useState("")
  const [importName, setImportName] = useState("")

  const actionBtn = (inst) => {
    const s = Number(inst.status)
    const uuid = inst.instanceUuid
    const b = pending[uuid]
    return (
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }} onClick={(e) => e.stopPropagation()}>
        {s === 0 && (
          <Button size="xs" variant="run" disabled={!!b} onClick={() => act(uuid, "open", "启动中…")}>
            启动
          </Button>
        )}
        {(s === 3 || s === 1) && (
          <Button size="xs" disabled={!!b} onClick={() => act(uuid, "stop", "已发送停止命令")}>
            停止
          </Button>
        )}
        {(s === 3 || s === 1) && (
          <Button size="xs" disabled={!!b} onClick={() => act(uuid, "restart", "重启中…")}>
            重启
          </Button>
        )}
        {(s === 3 || s === 1 || s === 2) && (
          <Button size="xs" variant="danger" disabled={!!b} onClick={() => act(uuid, "kill", "已强制终止")}>
            强杀
          </Button>
        )}
        <Button size="xs" variant="ghost" onClick={() => setEditing(inst)}>
          编辑
        </Button>
        <Button size="xs" variant="ghost" onClick={() => setDeleting(inst)}>
          删除
        </Button>
      </div>
    )
  }

  return (
    <div>
      <PageHead
        eyebrow="INSTANCES"
        title="实例"
        desc={`${list.length} 个实例 · 运行中 ${list.filter((i) => Number(i.status) === 3).length}`}
        actions={
          <>
            <Button onClick={() => setImporting(true)}>导入目录</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>新建实例</Button>
          </>
        }
      />

      {nodeError && <ErrorCard error={nodeError} retry={refresh} />}

      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        <div style={{ flex: 1, maxWidth: 360 }}>
          <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="搜索名称 / UUID…" />
        </div>
        <Select className="w-[150px]" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">全部状态</option>
          <option value="3">运行中</option>
          <option value="2">启动中</option>
          <option value="1">停止中</option>
          <option value="0">已停止</option>
        </Select>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead style={{ width: 160 }}>状态 / 名称</TableHead>
              <TableHead>UUID</TableHead>
              <TableHead>工作目录</TableHead>
              <TableHead>启动命令</TableHead>
              <TableHead style={{ width: 90 }}>进程</TableHead>
              <TableHead style={{ width: 120 }}>最后活动</TableHead>
              <TableHead style={{ width: 250, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((inst) => (
              <TableRow key={inst.instanceUuid} className="clickable" onClick={() => navigate(`/instances/${inst.instanceUuid}`)}>
                <TableCell>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <StatusBadge code={inst.status} />
                    <span style={{ fontWeight: 600, maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {inst.config?.nickname || "未命名"}
                    </span>
                  </div>
                  <div style={{ color: "var(--dim)", fontSize: 11, marginTop: 2, paddingLeft: 0 }}>
                    {inst.config?.type === "universal" ? "通用" : inst.config?.type}
                  </div>
                </TableCell>
                <TableCell className="mono-num" style={{ fontSize: 11, color: "var(--dim)", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {inst.instanceUuid}
                </TableCell>
                <TableCell style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11.5 }} title={inst.config?.cwd}>
                  {inst.config?.cwd || "—"}
                </TableCell>
                <TableCell style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 11.5 }} title={inst.config?.startCommand}>
                  {inst.config?.startCommand || "—"}
                </TableCell>
                <TableCell className="mono-num" style={{ fontSize: 11.5 }}>
                  {Number(inst.status) === 3 ? (
                    <>
                      <div style={{ color: "var(--muted)" }}>CPU {Number(inst.processInfo?.cpu ?? 0).toFixed(0)}%</div>
                      <div style={{ color: "var(--dim)" }}>{fmtSize(inst.processInfo?.memory ?? 0)}</div>
                    </>
                  ) : (
                    <span style={{ color: "var(--dim)" }}>—</span>
                  )}
                </TableCell>
                <TableCell style={{ fontSize: 11.5, color: "var(--dim)" }}>{fmtTime(inst.config?.lastDatetime / 1000)}</TableCell>
                <TableCell style={{ textAlign: "right" }}>{actionBtn(inst)}</TableCell>
              </TableRow>
            ))}
            {list.length === 0 && (
              <TableRow>
                <TableCell colSpan={7}>
                  <div className="empty">
                    <div className="empty-title">{keyword ? "没有匹配的实例" : "还没有实例"}</div>
                    {!keyword && (
                      <div>
                        <Button variant="primary" size="sm" onClick={() => setCreating(true)}>新建第一个实例</Button>
                      </div>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* 新建 */}
      {creating && (
        <Modal
          title="新建实例"
          onClose={() => setCreating(false)}
          width={620}
        >
          <InstanceForm onSubmit={doCreate} submitText="创建实例" busy={busy} />
        </Modal>
      )}

      {/* 编辑 */}
      {editing && (
        <Modal title={`编辑实例 · ${editing.config?.nickname}`} onClose={() => setEditing(null)} width={620}>
          <InstanceForm initial={editing.config} onSubmit={doUpdate} submitText="保存配置" busy={busy} />
        </Modal>
      )}

      {/* 删除 */}
      {deleting && (
        <Modal
          title={`删除实例 · ${deleting.config?.nickname}`}
          onClose={() => setDeleting(null)}
          width={460}
          footer={
            <>
              <Button onClick={() => setDeleting(null)}>取消</Button>
              <Button variant="danger" onClick={doDelete} disabled={busy}>
                删除实例
              </Button>
            </>
          }
        >
          <div style={{ color: "var(--muted)", lineHeight: 1.8 }}>
            即将从节点移除实例 <b style={{ color: "var(--ink)" }}>{deleting.config?.nickname}</b>（{deleting.instanceUuid}）。
            运行中的进程会先被终止。
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14, fontSize: 12.5, cursor: "pointer", color: "var(--stop)" }}>
            <Checkbox checked={deleteFiles} onCheckedChange={(c) => setDeleteFiles(c)} />
            同时删除工作目录 {deleting.config?.cwd}（不可恢复）
          </label>
        </Modal>
      )}

      {/* 导入 */}
      {importing && (
        <Modal title="导入目录为实例" onClose={() => setImporting(false)} width={520}
          footer={
            <>
              <Button onClick={() => setImporting(false)}>取消</Button>
              <Button variant="primary" onClick={doImport} disabled={busy}>导入</Button>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="目录路径" required hint="须包含服务端特征（根目录 *.jar、eula.txt、server.properties 等）">
              <Input value={importPath} onChange={(e) => setImportPath(e.target.value)} placeholder="D:\\servers\\my-server" />
            </Field>
            <Field label="实例名称" hint="留空使用目录名">
              <Input value={importName} onChange={(e) => setImportName(e.target.value)} placeholder="我的服务器" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  )
}
