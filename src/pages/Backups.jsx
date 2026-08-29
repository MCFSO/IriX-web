import { useCallback, useEffect, useState } from "react"
import { Button, Confirm, Empty, ErrorCard, Progress, Spinner, toast, toastError } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { del, get, post, ticketUrl } from "../lib/api"
import { fmtSize } from "../lib/format"

// 任务轮询 hook
function useTask() {
  const [task, setTask] = useState(null) // {jobId, status, percent, message, archivePath}
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!task?.jobId) return
    let alive = true
    const poll = async () => {
      try {
        const out = await get(`/api/instance/snapshot-progress?jobId=${encodeURIComponent(task.jobId)}`)
        if (!alive) return
        setTask((t) => ({ ...t, ...out }))
        if (out.status === "done" || out.status === "failed") {
          if (out.status === "done") toast(out.message || "任务完成")
          else toast(out.message || "任务失败", "err")
          return
        }
        setTimeout(poll, 1200)
      } catch (err) {
        if (alive) {
          toastError(err)
        }
      }
    }
    poll()
    return () => {
      alive = false
    }
  }, [task?.jobId])

  return { task, setTask, busy, setBusy }
}

export default function Backups({ uuid }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const { task, setTask, busy, setBusy } = useTask()
  const [confirm, setConfirm] = useState(null)

  const load = useCallback(async () => {
    try {
      const out = await get(`/api/instance/backups?uuid=${encodeURIComponent(uuid)}`)
      setItems(out?.items ?? [])
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [uuid])

  useEffect(() => {
    load()
  }, [load])

  const doSnapshot = async () => {
    setBusy(true)
    try {
      const out = await post("/api/instance/snapshot", { uuid, daemonId: "" })
      setTask({ jobId: out.jobId, status: "running", percent: 0, message: "已创建任务" })
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doRestore = (it) => {
    setConfirm({
      title: `恢复 · ${it.fileName}`,
      message: `恢复会先停止实例，并用该备份覆盖工作目录中的文件（zip 内同名文件将被替换），恢复后实例保持停止状态。\n\n确定要从该备份恢复吗？`,
      danger: true,
      onOk: async () => {
        setBusy(true)
        try {
          const out = await post("/api/instance/restore", { uuid, daemonId: "", archivePath: it.path })
          setConfirm(null)
          setTask({ jobId: out.jobId, status: "running", percent: 0, message: "已创建恢复任务" })
        } catch (err) {
          toastError(err)
        } finally {
          setBusy(false)
        }
      },
    })
  }

  const doDelete = (it) => {
    setConfirm({
      title: `删除备份 · ${it.fileName}`,
      message: "该操作不可恢复。",
      danger: true,
      onOk: async () => {
        try {
          await del(`/api/instance/backups?uuid=${encodeURIComponent(uuid)}`, { body: { paths: [it.path] } })
          toast("备份已删除")
          setConfirm(null)
          load()
        } catch (err) {
          toastError(err)
        }
      },
    })
  }

  const doDownload = async (it) => {
    try {
      const ticket = await post(`/api/instance/backups/download?uuid=${encodeURIComponent(uuid)}`, { path: it.path })
      const url = ticketUrl(ticket.addr, `/download/${encodeURIComponent(ticket.password)}/${encodeURIComponent(it.fileName)}`)
      const a = document.createElement("a")
      a.href = url
      a.download = it.fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
    } catch (err) {
      toastError(err)
    }
  }

  const taskDone = task && (task.status === "done" || task.status === "failed")

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center" }}>
        <Button variant="primary" size="sm" disabled={busy || (task && !taskDone)} onClick={doSnapshot}>
          {busy ? <Spinner size={12} /> : "⛭ 创建快照备份"}
        </Button>
        <span style={{ fontSize: 11.5, color: "var(--dim)" }}>
          把整个工作目录打包为 zip 存入节点备份区（运行中也可以备份）
        </span>
      </div>

      {task && !taskDone && (
        <Card style={{ marginBottom: 12, borderColor: "rgba(232,161,92,0.35)" }}>
          <CardContent style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Spinner size={14} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5, marginBottom: 6 }}>{task.message || "任务进行中…"}</div>
              {Number(task.percent) >= 0 && <Progress value={Number(task.percent) * 100} running />}
            </div>
          </CardContent>
        </Card>
      )}
      {taskDone && (
        <Card style={{ marginBottom: 12 }}>
          <CardContent style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className={`dot ${task.status === "done" ? "run" : "stopx"}`} />
            <span style={{ fontSize: 12.5 }}>{task.message}</span>
            <div style={{ marginLeft: "auto" }}>
              <Button size="xs" variant="ghost" onClick={() => { setTask(null); load() }}>知道了</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {error && <ErrorCard error={error} retry={load} />}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>备份文件</TableHead>
              <TableHead style={{ width: 110 }}>大小</TableHead>
              <TableHead style={{ width: 230 }}>时间</TableHead>
              <TableHead style={{ width: 190, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items === null ? (
              <TableRow><TableCell colSpan={4}><div className="empty"><Spinner /> 加载中…</div></TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>
                  <Empty title="还没有备份" desc="点击上方「创建快照备份」把实例目录打包存到节点" />
                </TableCell>
              </TableRow>
            ) : (
              items.map((it) => (
                <TableRow key={it.path}>
                  <TableCell className="mono-num" style={{ fontSize: 12 }}>{it.fileName}</TableCell>
                  <TableCell className="mono-num" style={{ color: "var(--dim)" }}>{fmtSize(it.size)}</TableCell>
                  <TableCell style={{ color: "var(--dim)", fontSize: 11.5 }}>{it.mtime}</TableCell>
                  <TableCell style={{ textAlign: "right" }}>
                    <div style={{ display: "flex", gap: 5, justifyContent: "flex-end" }}>
                      <Button size="xs" variant="ghost" onClick={() => doDownload(it)}>下载</Button>
                      <Button size="xs" variant="ghost" onClick={() => doRestore(it)}>恢复</Button>
                      <Button size="xs" variant="ghost" onClick={() => doDelete(it)}>删除</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {confirm && (
        <Confirm
          title={confirm.title}
          message={confirm.message}
          danger={confirm.danger}
          confirmText={confirm.danger ? "确认执行" : "确认"}
          onClose={() => setConfirm(null)}
          onConfirm={confirm.onOk}
          busy={busy}
        />
      )}
    </div>
  )
}
