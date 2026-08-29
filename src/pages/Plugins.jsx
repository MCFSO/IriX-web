import { useCallback, useEffect, useState } from "react"
import { Empty, ErrorCard, Spinner } from "../components/ui"
import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { get } from "../lib/api"
import { fmtSize } from "../lib/format"

export default function Plugins({ uuid }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const out = await get(`/api/instance/plugins?uuid=${encodeURIComponent(uuid)}`)
      setItems(out?.items ?? [])
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [uuid])

  useEffect(() => {
    load()
  }, [load])

  const plugins = (items ?? []).filter((i) => i.type === "plugin")
  const mods = (items ?? []).filter((i) => i.type === "mod")

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {error && <ErrorCard error={error} retry={load} />}

      <div style={{ fontSize: 11.5, color: "var(--dim)" }}>
        从 plugins/ 与 mods/ 目录中的 jar 解析出的元数据（plugin.yml / paper-plugin.yml / fabric.mod.json / mods.toml）。
        安装与删除请到「文件」页操作。
      </div>

      {items === null ? (
        <div className="empty"><Spinner /> 解析插件元数据…</div>
      ) : (
        <>
          <Card>
            <CardHeader className="flex items-center justify-between">
              <CardTitle className="h-title" style={{ fontSize: 12 }}>插件（plugins/）</CardTitle>
              <Badge variant="outline">{plugins.length}</Badge>
            </CardHeader>
            {plugins.length === 0 ? (
              <Empty title="没有插件" desc="把 jar 上传到 plugins/ 目录即可" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>插件</TableHead>
                    <TableHead style={{ width: 100 }}>版本</TableHead>
                    <TableHead style={{ width: 100 }}>大小</TableHead>
                    <TableHead>描述</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plugins.map((p) => (
                    <TableRow key={p.path}>
                      <TableCell>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          {p.iconBase64 ? (
                            <img src={`data:image/png;base64,${p.iconBase64}`} alt="" style={{ width: 26, height: 26, borderRadius: 4, objectFit: "contain", background: "var(--bg)" }} />
                          ) : (
                            <span style={{ color: "var(--info)", fontSize: 15 }}>❋</span>
                          )}
                          <div>
                            <div style={{ fontWeight: 600 }}>{p.name || p.fileName}</div>
                            <div style={{ fontSize: 11, color: "var(--dim)" }} className="mono-num">{p.fileName}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="mono-num" style={{ color: "var(--muted)" }}>{p.version || "—"}</TableCell>
                      <TableCell className="mono-num" style={{ color: "var(--dim)" }}>{fmtSize(p.size)}</TableCell>
                      <TableCell style={{ color: "var(--muted)", fontSize: 12, maxWidth: 380 }}>{p.description || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between">
              <CardTitle className="h-title" style={{ fontSize: 12 }}>Mod（mods/）</CardTitle>
              <Badge variant="outline">{mods.length}</Badge>
            </CardHeader>
            {mods.length === 0 ? (
              <Empty title="没有 Mod" desc="把 jar 放到 mods/ 目录即可" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mod</TableHead>
                    <TableHead style={{ width: 100 }}>版本</TableHead>
                    <TableHead style={{ width: 100 }}>大小</TableHead>
                    <TableHead>描述</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mods.map((p) => (
                    <TableRow key={p.path}>
                      <TableCell>
                        <div style={{ fontWeight: 600 }}>{p.name || p.fileName}</div>
                        <div style={{ fontSize: 11, color: "var(--dim)" }} className="mono-num">{p.path}</div>
                      </TableCell>
                      <TableCell className="mono-num" style={{ color: "var(--muted)" }}>{p.version || "—"}</TableCell>
                      <TableCell className="mono-num" style={{ color: "var(--dim)" }}>{fmtSize(p.size)}</TableCell>
                      <TableCell style={{ color: "var(--muted)", fontSize: 12, maxWidth: 380 }}>{p.description || "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
