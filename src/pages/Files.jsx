import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Field, Input, Modal, Spinner, toast, toastError } from "../components/ui"
import { Card } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { del, get, post, put, ticketUrl } from "../lib/api"
import { fmtSize, joinPath } from "../lib/format"

const PAGE_SIZE = 200

const ICONS = {
  dir: "▸",
  file: "·",
  zip: "▤",
  jar: "❋",
  log: "≡",
  txt: "≣",
  cfg: "◈",
  img: "▧",
}

function fileIcon(item) {
  if (item.type === 0) return ICONS.dir
  const n = item.name.toLowerCase()
  if (n.endsWith(".zip") || n.endsWith(".gz") || n.endsWith(".tar") || n.endsWith(".7z")) return ICONS.zip
  if (n.endsWith(".jar")) return ICONS.jar
  if (n.endsWith(".log")) return ICONS.log
  if (n.endsWith(".txt") || n.endsWith(".md") || n.endsWith(".json") || n.endsWith(".yml") || n.endsWith(".yaml") || n.endsWith(".properties") || n.endsWith(".toml") || n.endsWith(".conf") || n.endsWith(".ini") || n.endsWith(".cfg")) return ICONS.cfg
  if (n.endsWith(".png") || n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".gif") || n.endsWith(".webp")) return ICONS.img
  return ICONS.file
}

function iconColor(item) {
  if (item.type === 0) return "var(--brand)"
  const n = item.name.toLowerCase()
  if (n.endsWith(".zip") || n.endsWith(".gz") || n.endsWith(".tar") || n.endsWith(".7z")) return "var(--warn)"
  if (n.endsWith(".jar")) return "var(--info)"
  if (n.endsWith(".log")) return "var(--muted)"
  return "var(--dim)"
}

export default function Files({ uuid }) {
  const [path, setPath] = useState("/")
  const [data, setData] = useState(null) // {items, page, total, absolutePath}
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [sel, setSel] = useState(new Set())
  const [editor, setEditor] = useState(null) // {name, path, text, loading, dirty}
  const [busy, setBusy] = useState(null) // 当前异步操作名
  const [confirm, setConfirm] = useState(null) // {title, message, danger, onOk}
  const [trashOpen, setTrashOpen] = useState(false)
  const [page, setPage] = useState(1)
  const fileInputRef = useRef(null)
  const [renameTarget, setRenameTarget] = useState(null) // {item, name}
  const [copyTarget, setCopyTarget] = useState(null) // {item, destDir}
  const [newFileOpen, setNewFileOpen] = useState(false)
  const [newDirOpen, setNewDirOpen] = useState(false)
  const [newName, setNewName] = useState("")
  const [newDir, setNewDir] = useState("")

  const load = useCallback(
    async (p = path, pg = page) => {
      setLoading(true)
      try {
        const out = await get(`/api/files/list?uuid=${encodeURIComponent(uuid)}&target=${encodeURIComponent(p)}&page=${pg}&page_size=${PAGE_SIZE}`)
        out.items = (out.items ?? []).filter((i) => i.name !== ".irix-trash")
        setData(out)
        setError(null)      } catch (err) {
        setError(err)
      } finally {
        setLoading(false)
      }
    },
    [uuid, path, page],
  )

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uuid])

  const nav = (p) => {
    setPath(p)
    setPage(1)
    setSel(new Set())
    setData(null)
    load(p, 1)
  }

  const reload = () => load(path, page)

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const maxPage = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const toggle = (name) =>
    setSel((s) => {
      const n = new Set(s)
      if (n.has(name)) n.delete(name)
      else n.add(name)
      return n
    })

  /* ---------- 操作 ---------- */

  const doUpload = async (file) => {
    setBusy("upload")
    try {
      const ticket = await post(`/api/files/upload?uuid=${encodeURIComponent(uuid)}&upload_dir=${encodeURIComponent(path)}`)
      const url = ticketUrl(ticket.addr, `/upload/${encodeURIComponent(ticket.password)}`)
      await new Promise((resolve, reject) => {
        const fd = new FormData()
        fd.append("file", file)
        const xhr = new XMLHttpRequest()
        xhr.open("POST", url)
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`上传失败（HTTP ${xhr.status}）`)))
        xhr.onerror = () => reject(new Error("上传失败：无法连接节点直连地址（可能被 CORS/防火墙拦截）"))
        xhr.send(fd)
      })
      toast(`已上传 ${file.name}`)
      reload()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const doDownload = async (item) => {
    const full = joinPath(path, item.name)
    try {
      const ticket = await post(`/api/files/download?uuid=${encodeURIComponent(uuid)}&file_name=${encodeURIComponent(full)}`)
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

  const selectedNames = () => {
    // sel 存当前目录内的 name；转成相对 cwd 的完整路径
    return [...sel].map((n) => joinPath(path, n))
  }

  const doDelete = () => {
    const targets = selectedNames()
    setConfirm({
      title: `删除 ${targets.length} 项`,
      message: `将永久删除：\n${targets.join("\n")}`,
      danger: true,
      onOk: async () => {
        try {
          await del(`/api/files?uuid=${encodeURIComponent(uuid)}`, { body: { targets } })
          toast("已删除")
          setConfirm(null)
          setSel(new Set())
          reload()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const doTrash = async () => {
    const targets = selectedNames()
    setBusy("trash")
    try {
      await post("/api/files/trash", { uuid, targets })
      toast("已移入回收站")
      setSel(new Set())
      reload()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(null)
    }
  }

  const doCompress = async () => {
    const targets = selectedNames()
    setBusy("zip")
    try {
      await post(`/api/files/compress?uuid=${encodeURIComponent(uuid)}`, {
        type: 1,
        code: "utf-8",
        source: joinPath(path, `archive-${Date.now()}.zip`),
        targets,
      })
      toast("压缩完成")
      reload()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(null)
    }
  }

  const doExtract = async (item) => {
    const full = joinPath(path, item.name)
    setBusy("unzip")
    try {
      await post(`/api/files/compress?uuid=${encodeURIComponent(uuid)}`, { type: 2, code: "utf-8", source: full, targets: [path] })
      toast("解压完成")
      reload()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(null)
    }
  }

  const doRename = async () => {
    const src = joinPath(path, renameTarget.item.name)
    const dst = joinPath(path, renameTarget.name)
    try {
      await put(`/api/files/move?uuid=${encodeURIComponent(uuid)}`, { targets: [[src, dst]] })
      toast("已重命名")
      setRenameTarget(null)
      reload()
    } catch (err) {
      toastError(err)
    }
  }

  const doCopy = async () => {
    const src = joinPath(path, copyTarget.item.name)
    const dst = joinPath(copyTarget.destDir || "/", copyTarget.item.name)
    try {
      await post(`/api/files/copy?uuid=${encodeURIComponent(uuid)}`, { targets: [[src, dst]] })
      toast("已复制")
      setCopyTarget(null)
      reload()
    } catch (err) {
      toastError(err)
    }
  }

  const doMkdir = async () => {
    try {
      await post(`/api/files/mkdir?uuid=${encodeURIComponent(uuid)}`, { target: joinPath(path, newDir) })
      toast("目录已创建")
      setNewDir("")
      setNewDirOpen(false)
      reload()
    } catch (err) {
      toastError(err)
    }
  }

  const doTouch = async () => {
    try {
      await post(`/api/files/touch?uuid=${encodeURIComponent(uuid)}`, { target: joinPath(path, newName) })
      toast("文件已创建")
      setNewName("")
      setNewFileOpen(false)
      reload()
    } catch (err) {
      toastError(err)
    }
  }

  const openEditor = async (item) => {
    const full = joinPath(path, item.name)
    setEditor({ name: item.name, path: full, loading: true, text: "", dirty: false })
    try {
      const text = await put(`/api/files/?uuid=${encodeURIComponent(uuid)}`, { target: full })
      setEditor((e) => ({ ...e, text, loading: false }))
    } catch (err) {
      setEditor(null)
      toastError(err)
    }
  }

  const saveEditor = async () => {
    setBusy("save")
    try {
      await put(`/api/files/?uuid=${encodeURIComponent(uuid)}`, { target: editor.path, text: editor.text })
      toast("已保存")
      setEditor((e) => ({ ...e, dirty: false }))
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(null)
    }
  }

  /* ---------- 渲染 ---------- */

  const crumbs = useMemo(() => {
    const parts = path.split("/").filter(Boolean)
    const list = [{ name: "根目录", path: "/" }]
    let acc = ""
    for (const p of parts) {
      acc += `/${p}`
      list.push({ name: p, path: acc })
    }
    return list
  }, [path])

  return (
    <div>
      {error && <ErrorCard error={error} retry={reload} />}

      {/* 工具栏 */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, alignItems: "center" }}>
        <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={busy === "upload"}>
          {busy === "upload" ? <Spinner size={12} /> : "↑ 上传"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            for (const f of e.target.files) doUpload(f)
          }}
        />
        <Button size="sm" onClick={() => { setNewFileOpen(true); setNewName("") }} disabled={!!busy}>新建文件</Button>
        <Button size="sm" onClick={() => { setNewDirOpen(true); setNewDir("") }} disabled={!!busy}>新建目录</Button>
        <Button size="sm" disabled={sel.size !== 1 || !!busy} onClick={() => setRenameTarget({ item: items.find((i) => sel.has(i.name)), name: [...sel][0] })}>
          重命名
        </Button>
        <Button size="sm" disabled={sel.size !== 1 || !!busy} onClick={() => setCopyTarget({ item: items.find((i) => sel.has(i.name)), destDir: "/" })}>
          复制到…
        </Button>
        <Button size="sm" disabled={sel.size === 0 || !!busy} onClick={doCompress}>
          {busy === "zip" ? <Spinner size={12} /> : "打包为 zip"}
        </Button>
        <Button size="sm" disabled={sel.size === 0 || !!busy} onClick={doTrash}>移入回收站</Button>
        <Button size="sm" variant="danger" disabled={sel.size === 0 || !!busy} onClick={doDelete}>
          删除
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setTrashOpen(true)}>回收站</Button>
        <span style={{ marginLeft: "auto", fontSize: 11.5, color: "var(--dim)" }} className="mono-num">
          {total} 项 · 已选 {sel.size}
        </span>
      </div>

      {/* 面包屑 */}
      <div style={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", marginBottom: 10, fontSize: 12.5 }}>
        {crumbs.map((c, idx) => (
          <span key={c.path}>
            {idx > 0 && <span style={{ color: "var(--line-strong)", margin: "0 6px" }}>/</span>}
            {idx === crumbs.length - 1 ? (
              <span style={{ color: "var(--brand)" }}>{c.name}</span>
            ) : (
              <a className="link" onClick={() => nav(c.path)}>{c.name}</a>
            )}
          </span>
        ))}
      </div>

      <Card style={{ overflowX: "auto" }}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead style={{ width: 36 }}>
                <Checkbox checked={items.length > 0 && items.every((i) => sel.has(i.name))} onCheckedChange={() => setSel(items.length && items.every((i) => sel.has(i.name)) ? new Set() : new Set(items.map((i) => i.name)))} />
              </TableHead>
              <TableHead>名称</TableHead>
              <TableHead style={{ width: 100 }}>大小</TableHead>
              <TableHead style={{ width: 90 }}>权限</TableHead>
              <TableHead style={{ width: 220 }}>修改时间</TableHead>
              <TableHead style={{ width: 150, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6}>
                  <div className="empty"><Spinner /> 加载中…</div>
                </TableCell>
              </TableRow>
            )}
            {items.map((item) => (
              <TableRow key={item.name}>
                <TableCell>
                  <Checkbox checked={sel.has(item.name)} onCheckedChange={() => toggle(item.name)} />
                </TableCell>
                <TableCell
                  style={{ cursor: "pointer", maxWidth: 420, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  onClick={() => (item.type === 0 ? nav(joinPath(path, item.name)) : openEditor(item))}
                  title={item.type === 0 ? "进入目录" : "查看/编辑"}
                >
                  <span style={{ color: iconColor(item), marginRight: 8 }}>{fileIcon(item)}</span>
                  {item.name}
                </TableCell>
                <TableCell className="mono-num" style={{ color: "var(--dim)", fontSize: 11.5 }}>{item.type === 0 ? "—" : fmtSize(item.size)}</TableCell>
                <TableCell className="mono-num" style={{ color: "var(--dim)", fontSize: 11.5 }}>{item.mode?.toString(8) ?? "—"}</TableCell>
                <TableCell style={{ color: "var(--dim)", fontSize: 11 }}>{item.time}</TableCell>
                <TableCell style={{ textAlign: "right" }}>
                  {item.type === 1 && (
                    <div style={{ display: "flex", gap: 5, justifyContent: "flex-end" }}>
                      {(item.name.toLowerCase().endsWith(".zip") || item.name.toLowerCase().endsWith(".tar")) && (
                        <Button size="xs" variant="ghost" disabled={busy === "unzip"} onClick={() => doExtract(item)}>
                          解压
                        </Button>
                      )}
                      <Button size="xs" variant="ghost" onClick={() => doDownload(item)}>
                        下载
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!loading && items.length === 0 && (
              <TableRow>
                <TableCell colSpan={6}>
                  <Empty title="目录为空" desc={path === "/" ? "点击上方按钮上传文件或新建目录" : "该目录下没有文件"} />
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {maxPage > 1 && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: "1px solid var(--line)", fontSize: 12 }}>
            <Button size="xs" disabled={page <= 1} onClick={() => { setPage(page - 1); load(path, page - 1) }}>← 上一页</Button>
            <span style={{ color: "var(--dim)" }} className="mono-num">{page} / {maxPage}</span>
            <Button size="xs" disabled={page >= maxPage} onClick={() => { setPage(page + 1); load(path, page + 1) }}>下一页 →</Button>
          </div>
        )}
      </Card>

      {/* 文件编辑器 */}
      {editor && (
        <Modal
          title={`编辑 · ${editor.name}`}
          onClose={() => setEditor(null)}
          width={820}
          footer={
            <>
              <span style={{ marginRight: "auto", fontSize: 11.5, color: "var(--dim)" }}>
                {editor.dirty ? "有未保存的修改" : "已同步"} · 文本上限 8 MiB
              </span>
              <Button onClick={() => setEditor(null)}>关闭</Button>
              <Button variant="primary" disabled={busy === "save" || !editor.dirty} onClick={saveEditor}>
                {busy === "save" ? <Spinner size={12} /> : "保存"}
              </Button>
            </>
          }
        >
          {editor.loading ? (
            <div className="empty"><Spinner /> 读取文件…</div>
          ) : (
            <textarea
              className="code-editor"
              style={{ minHeight: 420 }}
              value={editor.text}
              spellCheck={false}
              onChange={(e) => setEditor((x) => ({ ...x, text: e.target.value, dirty: true }))}
            />
          )}
        </Modal>
      )}

      {/* 新建文件 */}
      {newFileOpen && (
        <Modal title="新建文件" onClose={() => setNewFileOpen(false)} width={420}
          footer={<><Button onClick={() => setNewFileOpen(false)}>取消</Button><Button variant="primary" onClick={doTouch}>创建</Button></>}
        >
          <Field label="文件名" hint={`将创建于 ${path === "/" ? "根目录" : path}`}>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus onKeyDown={(e) => e.key === "Enter" && doTouch()} placeholder="eula.txt" />
          </Field>
        </Modal>
      )}

      {/* 新建目录 */}
      {newDirOpen && (
        <Modal title="新建目录" onClose={() => setNewDirOpen(false)} width={420}
          footer={<><Button onClick={() => setNewDirOpen(false)}>取消</Button><Button variant="primary" onClick={doMkdir}>创建</Button></>}
        >
          <Field label="目录名" hint={`将创建于 ${path === "/" ? "根目录" : path}`}>
            <Input value={newDir} onChange={(e) => setNewDir(e.target.value)} autoFocus onKeyDown={(e) => e.key === "Enter" && doMkdir()} placeholder="backups" />
          </Field>
        </Modal>
      )}

      {/* 重命名 */}
      {renameTarget && (
        <Modal title={`重命名 · ${renameTarget.item.name}`} onClose={() => setRenameTarget(null)} width={420}
          footer={<><Button onClick={() => setRenameTarget(null)}>取消</Button><Button variant="primary" onClick={doRename}>重命名</Button></>}
        >
          <Field label="新名称">
            <Input value={renameTarget.name} onChange={(e) => setRenameTarget((x) => ({ ...x, name: e.target.value }))} autoFocus onKeyDown={(e) => e.key === "Enter" && doRename()} />
          </Field>
        </Modal>
      )}

      {/* 复制到 */}
      {copyTarget && (
        <Modal title={`复制 · ${copyTarget.item.name}`} onClose={() => setCopyTarget(null)} width={420}
          footer={<><Button onClick={() => setCopyTarget(null)}>取消</Button><Button variant="primary" onClick={doCopy}>复制</Button></>}
        >
          <Field label="目标目录" hint="以 / 开头，相对于实例工作目录">
            <Input value={copyTarget.destDir} onChange={(e) => setCopyTarget((x) => ({ ...x, destDir: e.target.value }))} autoFocus onKeyDown={(e) => e.key === "Enter" && doCopy()} />
          </Field>
        </Modal>
      )}

      {/* 确认 */}
      {confirm && (
        <Confirm
          title={confirm.title}
          message={confirm.message}
          danger={confirm.danger}
          confirmText={confirm.danger ? "永久删除" : "确认"}
          onClose={() => setConfirm(null)}
          onConfirm={confirm.onOk}
        />
      )}

      {trashOpen && (
        <TrashModal uuid={uuid} onClose={() => setTrashOpen(false)} onRestored={reload} />
      )}
    </div>
  )
}

function TrashModal({ uuid, onClose, onRestored }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const out = await get(`/api/files/trash/list?uuid=${encodeURIComponent(uuid)}`)
      setItems(Array.isArray(out?.items) ? out.items : out)
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [uuid])

  useEffect(() => {
    load()
  }, [load])

  const act = async (fn, msg) => {
    setBusy(true)
    try {
      await fn()
      toast(msg)
      await load()
      onRestored?.()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="回收站" onClose={onClose} width={640}
      footer={<>
        <Button onClick={onClose}>关闭</Button>
        <Button variant="danger" disabled={busy} onClick={() => act(() => post("/api/files/trash/empty", { uuid, ids: [] }), "回收站已清空")}>
          清空回收站
        </Button>
      </>}
    >
      {error ? (
        <ErrorCard error={error} retry={load} />
      ) : !items ? (
        <div className="empty"><Spinner /> 加载中…</div>
      ) : items.length === 0 ? (
        <Empty title="回收站是空的" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead style={{ width: 110 }}>原路径</TableHead>
              <TableHead style={{ width: 150 }}>删除时间</TableHead>
              <TableHead style={{ width: 90, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((it) => (
              <TableRow key={it.id}>
                <TableCell>{it.name}</TableCell>
                <TableCell style={{ fontSize: 11, color: "var(--dim)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.originalPath}>{it.originalPath}</TableCell>
                <TableCell style={{ fontSize: 11, color: "var(--dim)" }}>{it.deletedAt ? new Date(it.deletedAt).toLocaleString("zh-CN", { hour12: false }) : "—"}</TableCell>
                <TableCell style={{ textAlign: "right" }}>
                  <Button size="xs" disabled={busy} onClick={() => act(() => post("/api/files/trash/restore", { uuid, ids: [it.id] }), "已还原")}>
                    还原
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Modal>
  )
}
