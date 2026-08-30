import { useEffect, useState } from "react"
import { Button, Confirm, Field, Input, Modal, PageHead, Spinner, toast, usePanel } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { addNode, defaultBase, getActiveId, getNodes, ping, probeBase, removeNode, setActiveNode, updateNode } from "../lib/api"
import { useConn } from "../lib/hooks"

export default function Nodes() {
  const conn = useConn()
  const { instances, nodeError, refresh } = usePanel()
  const [nodes, setNodes] = useState(getNodes())
  const [probes, setProbes] = useState({}) // id → "reachable" | "down" | null
  const [editing, setEditing] = useState(null) // node 或 "new"
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [testMsg, setTestMsg] = useState({})

  // 后台探测非激活节点的可达性（20s 一轮，并行）
  useEffect(() => {
    const tick = async () => {
      const list = getNodes()
      const active = getActiveId()
      const targets = list.filter((n) => n.id !== active)
      const rs = await Promise.allSettled(targets.map((n) => probeBase(n.base)))
      setProbes(Object.fromEntries(targets.map((n, i) => {
        const r = rs[i]
        return [n.id, r.status === "fulfilled" && r.value.reachable ? "reachable" : "down"]
      })))
    }
    tick()
    const t = setInterval(tick, 20000)
    return () => clearInterval(t)
  }, [nodes.length])

  const doSwitch = async (id) => {
    setActiveNode(id)
    toast("已切换节点")
    await refresh()
  }

  const doTest = async (n) => {
    setTestMsg((m) => ({ ...m, [n.id]: "测试中…" }))
    const res = await ping({ base: n.base, apikey: n.apikey })
    setTestMsg((m) => ({ ...m, [n.id]: res.ok ? "✓ 连接正常" : res.message }))
    setProbes((p) => ({ ...p, [n.id]: res.ok ? "reachable" : "down" }))
  }

  const doDelete = async () => {
    setBusy(true)
    try {
      const rest = removeNode(deleting.id)
      toast("节点已移除")
      setDeleting(null)
      setNodes(rest)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHead
        eyebrow="NODES"
        title="节点管理"
        desc="按需添加多个 IriX 节点，随时切换当前节点；当前节点的数据（实例/审计/设置）随之整体切换"
        actions={<Button variant="primary" onClick={() => setEditing("new")}>+ 添加节点</Button>}
      />

      <Card style={{ marginBottom: 12 }}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead style={{ width: 90 }}>状态</TableHead>
              <TableHead>名称</TableHead>
              <TableHead>地址</TableHead>
              <TableHead style={{ width: 110 }}>认证</TableHead>
              <TableHead style={{ width: 280, textAlign: "right" }}>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {nodes.map((n) => {
              const active = n.id === conn.id
              const state = active ? (nodeError ? "down" : "reachable") : probes[n.id] ?? null
              return (
                <TableRow key={n.id} style={active ? { background: "var(--raised)" } : undefined}>
                  <TableCell>
                    <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <span className={`dot ${state === "reachable" ? "run" : state === "down" ? "stopx" : "stop"}`} />
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>
                        {active ? "当前" : state === "reachable" ? "在线" : state === "down" ? "不可达" : "—"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{n.name}</div>
                    {active && instances != null && (
                      <div style={{ fontSize: 11, color: "var(--dim)", marginTop: 2 }}>
                        {instances.length} 个实例 · 运行中 {instances.filter((i) => Number(i.status) === 3).length}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="mono-num" style={{ fontSize: 11.5, color: "var(--muted)" }}>
                    {n.base || "同源"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={n.apikey ? "text-sky-400 bg-sky-400/10 border-sky-400/30" : "text-muted-foreground bg-muted/60"}>
                      {n.apikey ? "已配置密钥" : "无认证"}
                    </Badge>
                  </TableCell>
                  <TableCell style={{ textAlign: "right" }}>
                    <div style={{ display: "flex", gap: 5, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      {!active && (
                        <Button size="xs" variant="run" onClick={() => doSwitch(n.id)}>切换到此</Button>
                      )}
                      <Button size="xs" variant="ghost" onClick={() => doTest(n)}>测试</Button>
                      <Button size="xs" variant="ghost" onClick={() => setEditing(n)}>编辑</Button>
                      <Button size="xs" variant="ghost" onClick={() => setDeleting(n)}>移除</Button>
                    </div>
                    {testMsg[n.id] && (
                      <div style={{ fontSize: 11, color: testMsg[n.id].startsWith("✓") ? "var(--run)" : "var(--stop)", marginTop: 4, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {testMsg[n.id]}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
            {nodes.length === 0 && (
              <TableRow>
                <TableCell colSpan={5}>
                  <div className="empty">
                    <div className="empty-title">还没有节点</div>
                    <div style={{ marginBottom: 12 }}>添加你的第一个 IriX 节点（地址 + 密钥）</div>
                    <Button variant="primary" size="sm" onClick={() => setEditing("new")}>+ 添加节点</Button>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <div style={{ fontSize: 11.5, color: "var(--dim)", lineHeight: 1.8 }}>
        说明：节点凭据只保存在本机浏览器 localStorage。切换节点后总览/实例/审计等全部数据切换到新节点；
        保险库解锁令牌按节点分别保存。生产部署建议把面板与各节点放在同一反向代理域名下（地址留空=同源），
        或为每个节点配置独立代理前缀。
      </div>

      {editing && (
        <NodeForm
          node={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(n) => {
            setEditing(null)
            setNodes(getNodes())
            toast(editing === "new" ? `已添加节点「${n.name}」并设为当前` : "节点已更新")
            refresh()
          }}
        />
      )}

      {deleting && (
        <Confirm
          title={`移除节点 · ${deleting.name}`}
          message={`将把节点「${deleting.name}」（${deleting.base || "同源"}）从面板移除；节点本身不受影响。${deleting.id === conn.id ? "\n当前节点被移除后将切换到剩余节点（没有剩余则回到登录页）。" : ""}`}
          danger
          confirmText="移除"
          onClose={() => setDeleting(null)}
          onConfirm={doDelete}
          busy={busy}
        />
      )}
    </div>
  )
}

function NodeForm({ node, onClose, onSaved }) {
  const [name, setName] = useState(node?.name ?? "")
  const [base, setBase] = useState(node?.base ?? defaultBase())
  const [apikey, setApikey] = useState(node?.apikey ?? "")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // {ok, message, hint}
  const [detecting, setDetecting] = useState(false)
  const [detectMsg, setDetectMsg] = useState(null) // {ok, text}
  const [showPairGuide, setShowPairGuide] = useState(false)

  // 新增节点时自动探测：同源 → /node-api 代理依次尝试，命中即自动填地址
  useEffect(() => {
    if (node) return
    let alive = true
    const candidates = []
    for (const c of ["", "/node-api", defaultBase()]) {
      if (!candidates.includes(c)) candidates.push(c)
    }
    ;(async () => {
      setDetecting(true)
      let found = null
      for (const c of candidates) {
        const res = await probeBase(c)
        if (res.reachable) {
          found = { c, res }
          break
        }
      }
      if (!alive) return
      if (found) {
        setBase(found.c)
        setDetectMsg({
          ok: true,
          text: found.res.needsAuth
            ? `已检测到节点（${found.c === "" ? "同源" : found.c}），请输入密钥`
            : `已检测到节点（${found.c === "" ? "同源" : found.c}），无需认证`,
        })
      } else {
        setDetectMsg({ ok: false, text: "未自动检测到节点，请确认节点已启动，并手动填写地址" })
      }
      setDetecting(false)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node])

  const save = async () => {
    setBusy(true)
    setResult(null)
    const candidate = { id: node?.id, name: name.trim() || base.trim() || "未命名节点", base: base.trim(), apikey: apikey.trim() }
    const res = await ping(candidate)
    if (!res.ok) {
      setResult(res)
      setBusy(false)
      return
    }
    const saved = node ? updateNode(candidate) : addNode(candidate)
    onSaved(saved)
    setBusy(false)
  }

  return (
    <Modal
      title={node ? `编辑节点 · ${node.name}` : "添加节点"}
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? <Spinner size={12} /> : node ? "保存并测试" : "添加并连接"}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {detecting && (
          <div style={{ fontSize: 12.5, color: "var(--muted)", display: "flex", alignItems: "center", gap: 8 }}>
            <Spinner size={12} /> 正在自动探测节点（同源 → /node-api 代理）…
          </div>
        )}
        {!detecting && detectMsg && (
          <div style={{ fontSize: 12.5, color: detectMsg.ok ? "var(--run)" : "var(--warn)", display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`dot ${detectMsg.ok ? "run" : "busy"}`} />
            <span>{detectMsg.text}</span>
          </div>
        )}
        <Field label="节点名称" hint="给自己看的备注，如「家里小主机」「云服务器」">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="家里小主机" autoFocus />
        </Field>
        <Field label="节点地址" hint="留空 = 与面板同源（反向代理）；/node-api = 开发代理；http(s)://host:port = 直连（新版节点已支持跨源）">
          <Input value={base} onChange={(e) => setBase(e.target.value)} placeholder={defaultBase() || "http://127.0.0.1:12346"} />
        </Field>
        <Field label="API 密钥 / 配对码" hint="对应节点的 -apikey 参数或首次启动日志里的配对码；未启用认证可留空">
          <Input value={apikey} onChange={(e) => setApikey(e.target.value)} type="password" placeholder="apikey" />
        </Field>
        <div>
          <button type="button" className="link" style={{ background: "none", border: "none", padding: 0, fontSize: 12 }} onClick={() => setShowPairGuide((v) => !v)}>
            {showPairGuide ? "▾ 收起" : "▸"} 找不到密钥？（配对码在哪）
          </button>
          {showPairGuide && (
            <Card style={{ marginTop: 8, borderColor: "var(--line)" }}>
              <CardContent style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.9 }}>
                1. 配对码在节点<b>首次启动</b>的控制台日志里打印过（“首次启动：已生成配对码”一段），只显示一次；
                <br />
                2. 忘记配对码：删除节点数据目录下的 <code style={{ color: "var(--info)" }}>auth.hash</code> 并重启节点，会生成新配对码；
                <br />
                3. 用 <code style={{ color: "var(--info)" }}>-apikey 你的密钥</code> 启动节点则填该密钥，不经过配对码。
              </CardContent>
            </Card>
          )}
        </div>
        {result && !result.ok && (
          <Card style={{ borderColor: "rgba(255,123,114,0.45)" }}>
            <CardContent style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ color: "var(--stop)", fontSize: 12.5 }}>{result.message}</div>
              {result.hint && <div style={{ color: "var(--warn)", fontSize: 12, lineHeight: 1.7 }}>{result.hint}</div>}
            </CardContent>
          </Card>
        )}
        {result?.ok && <div style={{ color: "var(--run)", fontSize: 12.5 }}>✓ 连接正常</div>}
      </div>
    </Modal>
  )
}
