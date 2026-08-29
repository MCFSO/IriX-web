import { useState } from "react"
import { toast, toastError } from "../components/ui"
import InstanceForm from "../components/InstanceForm"
import { put } from "../lib/api"
import { fmtTime } from "../lib/format"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"

export default function InstanceSettings({ inst, onSaved }) {
  const [busy, setBusy] = useState(false)

  const save = async (payload) => {
    setBusy(true)
    try {
      await put(`/api/instance?uuid=${encodeURIComponent(inst.instanceUuid)}`, payload)
      toast("配置已更新")
      onSaved?.()
    } catch (err) {
      toastError(err)
      throw err
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Card>
        <CardContent>
          <dl className="kv">
            <dt>实例 UUID</dt>
            <dd className="mono-num" style={{ fontSize: 11.5 }}>{inst.instanceUuid}</dd>
            <dt>创建时间</dt>
            <dd>{fmtTime((inst.config?.createDatetime ?? 0) / 1000)}</dd>
            <dt>最后操作</dt>
            <dd>{fmtTime((inst.config?.lastDatetime ?? 0) / 1000)}</dd>
            <dt>累计启动次数</dt>
            <dd>{inst.started ?? 0}</dd>
            <dt>工作目录占用</dt>
            <dd>{inst.space != null && inst.space > 0 ? `${(inst.space / 1048576).toFixed(1)} MB` : "—"}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>编辑配置</CardTitle>
        </CardHeader>
        <CardContent>
          <InstanceForm initial={inst.config} onSubmit={save} submitText="保存配置" busy={busy} />
        </CardContent>
      </Card>
    </div>
  )
}
