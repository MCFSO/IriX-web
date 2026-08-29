import { useEffect, useState } from "react"
import { Link } from "../lib/router"
import { useAccount } from "../lib/hooks"
import { Button, Confirm, ErrorCard, Field, Input, Modal, PageHead, Spinner, toast, toastError } from "../components/ui"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  getAccountToken,
  listAccounts,
  createAccount,
  deleteAccount,
  getCatalog,
  getMe,
  setGroupPerms,
  setEndpointPerms,
  resetPassword,
} from "../lib/api"

const ROLE = (a) =>
  a.builtin ? "内置管理员" : a.isAdmin ? "管理员" : "普通账户"

function fmtTime(ms) {
  return ms ? new Date(ms).toLocaleString("zh-CN", { hour12: false }) : "—"
}

/* ============ 权限矩阵 ============ */

function PermMatrix({ username, readOnly, onClose }) {
  const [groups, setGroups] = useState(null)
  const [perms, setPerms] = useState({}) // key -> bool（当前值，含未保存改动）
  const [saved, setSaved] = useState({}) // key -> bool（节点已保存的值）
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [openGroup, setOpenGroup] = useState(null)

  useEffect(() => {
    let alive = true
    Promise.all([getCatalog(), getMe()])
      .then(([cat, me]) => {
        if (!alive) return
        setGroups(Array.isArray(cat) ? cat : [])
        const init = me?.permissions && typeof me.permissions === "object" ? me.permissions : {}
        setPerms({ ...init })
        setSaved({ ...init })
      })
      .catch((e) => alive && setErr(e))
    return () => {
      alive = false
    }
  }, [])

  const groupState = (g) => {
    const keys = g.entries.map((e) => e.key)
    const on = keys.filter((k) => perms[k]).length
    if (on === 0) return false
    if (on === keys.length) return true
    return "mixed"
  }

  const toggleGroup = async (g) => {
    const enable = groupState(g) !== true
    // 本地立即反映，随后向节点提交整组开关
    const next = { ...perms }
    for (const e of g.entries) next[e.key] = enable
    setPerms(next)
    if (readOnly) return
    setBusy(true)
    try {
      await setGroupPerms(username, g.name, enable)
      setSaved(next)
      toast(enable ? `已开启整组「${g.name}」` : `已关闭整组「${g.name}」`)
    } catch (e) {
      setPerms(saved) // 回滚
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const toggleEntry = async (key) => {
    const next = { ...perms, [key]: !perms[key] }
    setPerms(next)
    if (readOnly) return
    setBusy(true)
    try {
      await setEndpointPerms(username, { [key]: !!next[key] })
      setSaved(next)
    } catch (e) {
      setPerms(saved)
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  if (err) return <ErrorCard error={err} retry={onClose} />
  if (!groups) return <div className="empty"><Spinner /> 加载权限目录…</div>

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {readOnly && (
        <div style={{ fontSize: 12.5, color: "var(--warn)" }}>
          ⚠ 当前非管理员，仅可查看账户的权限开关，无法修改。
        </div>
      )}
      {groups.map((g) => {
        const st = groupState(g)
        const open = openGroup === g.name
        return (
          <Card key={g.name}>
            <CardHeader className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5">
                <Switch
                  checked={st === true}
                  aria-label={`整组 ${g.name}`}
                  disabled={busy || readOnly}
                  onCheckedChange={() => toggleGroup(g)}
                />
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 text-left"
                  onClick={() => setOpenGroup(open ? null : g.name)}
                >
                  <CardTitle className="h-title" style={{ fontSize: 12 }}>{g.name}</CardTitle>
                  <div style={{ fontSize: 11, color: "var(--dim)" }}>
                    {g.entries.length} 个端点 · {st === true ? "全部开启" : st === false ? "全部关闭" : "部分开启"}
                  </div>
                </button>
              </div>
              <span style={{ color: "var(--dim)", fontSize: 11 }}>{open ? "▾" : "▸"}</span>
            </CardHeader>
            {open && (
              <CardContent className="pt-0" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {g.entries.map((e) => (
                  <div key={e.key} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mono-num truncate" style={{ fontSize: 11.5, color: "var(--ink)" }}>{e.key}</div>
                      <div style={{ fontSize: 11, color: "var(--dim)" }}>{e.desc}</div>
                    </div>
                    <Switch
                      checked={!!perms[e.key]}
                      disabled={busy || readOnly}
                      onCheckedChange={() => toggleEntry(e.key)}
                      aria-label={e.desc}
                    />
                  </div>
                ))}
              </CardContent>
            )}
          </Card>
        )
      })}
    </div>
  )
}

/* ============ 账户管理页 ============ */

export default function Accounts() {
  const { me, hasToken, reload: reloadMe } = useAccount()
  const [list, setList] = useState(null)
  const [listErr, setListErr] = useState(null)
  const [loading, setLoading] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [permTarget, setPermTarget] = useState(null)
  const [del, setDel] = useState(null)
  const [form, setForm] = useState({ username: "", password: "", isAdmin: false })
  const [resetPwd, setResetPwd] = useState("")
  const [busy, setBusy] = useState(false)

  const reload = async () => {
    setLoading(true)
    try {
      const out = await listAccounts()
      setList(Array.isArray(out) ? out : [])
      setListErr(null)
    } catch (e) {
      setListErr(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  // 未通过账户系统登录：引导登录
  if (!hasToken) {
    return (
      <div>
        <PageHead eyebrow="ACCOUNTS" title="账户管理" desc="登录节点账户系统后可管理多账户与端点权限" />
        <Card>
          <CardContent style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>
              当前未登录节点账户。节点账户系统独立于节点密钥（apikey），支持多账户、角色与逐端点权限控制。
            </div>
            <Button variant="primary" render={<Link to="/accounts/login" />}>前往登录</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // 账户系统未启用 / 接口不可用
  if (listErr) {
    return (
      <div>
        <PageHead eyebrow="ACCOUNTS" title="账户管理" />
        <ErrorCard error={listErr} retry={reload} />
      </div>
    )
  }

  const isAdmin = !!me?.isAdmin

  const doCreate = async () => {
    setBusy(true)
    try {
      await createAccount(form)
      toast(`已创建账户 ${form.username}`)
      setCreateOpen(false)
      setForm({ username: "", password: "", isAdmin: false })
      reload()
    } catch (e) {
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const doDelete = async () => {
    if (!del) return
    setBusy(true)
    try {
      await deleteAccount(del.username)
      toast(`已删除账户 ${del.username}`)
      setDel(null)
      reload()
    } catch (e) {
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const doReset = async () => {
    if (!resetTarget) return
    setBusy(true)
    try {
      await resetPassword(resetTarget.username, resetPwd)
      toast(`已重置 ${resetTarget.username} 的密码`)
      setResetTarget(null)
      setResetPwd("")
    } catch (e) {
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const rows = Array.isArray(list) ? list : []

  return (
    <div>
      <PageHead
        eyebrow="ACCOUNTS"
        title="账户管理"
        desc={me ? `当前：${me.username}${me.isAdmin ? " · 管理员" : ""}` : ""}
        actions={isAdmin && (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>+ 添加账户</Button>
        )}
      />

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>账户列表</CardTitle>
          {loading && <Spinner size={12} />}
        </CardHeader>
        <CardContent>
          {!list && !loading ? (
            <div className="empty"><Spinner /> 加载中…</div>
          ) : rows.length === 0 ? (
            <div className="empty"><div className="empty-title">暂无账户</div></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>用户名</TableHead>
                  <TableHead style={{ width: 130 }}>角色</TableHead>
                  <TableHead style={{ width: 180 }}>创建时间</TableHead>
                  {isAdmin && <TableHead style={{ width: 200 }}>操作</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((a) => (
                  <TableRow key={a.username}>
                    <TableCell style={{ fontWeight: 600 }}>{a.username}{a.builtin && <Badge variant="outline" className="ml-2">内置</Badge>}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={a.isAdmin ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" : ""}>
                        {ROLE(a)}
                      </Badge>
                    </TableCell>
                    <TableCell style={{ fontSize: 11.5, color: "var(--dim)" }}>{fmtTime(a.createdAt)}</TableCell>
                    {isAdmin && (
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Button size="xs" variant="ghost" onClick={() => setPermTarget(a)}>权限</Button>
                          {!a.builtin && (
                            <>
                              <Button size="xs" variant="ghost" onClick={() => setResetTarget(a)}>重置密码</Button>
                              <Button size="xs" variant="ghost" className="text-(--stop)" onClick={() => setDel(a)}>删除</Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* 创建账户 */}
      {createOpen && (
        <Modal
          title="添加账户"
          width={420}
          onClose={() => setCreateOpen(false)}
          footer={
            <>
              <Button onClick={() => setCreateOpen(false)}>取消</Button>
              <Button variant="primary" onClick={doCreate} disabled={busy || !form.username || !form.password}>
                {busy ? <Spinner size={12} /> : "创建"}
              </Button>
            </>
          }
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="用户名" required hint="1-64 位字母 / 数字 / 下划线 / 连字符">
              <Input value={form.username} onChange={(e) => setForm((s) => ({ ...s, username: e.target.value }))} placeholder="如 ops-alice" />
            </Field>
            <Field label="密码" required hint="不少于 8 位">
              <Input type="password" value={form.password} onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))} />
            </Field>
            <label className="flex items-center gap-2.5 text-sm text-(--muted)">
              <Switch checked={form.isAdmin} onCheckedChange={(v) => setForm((s) => ({ ...s, isAdmin: !!v }))} />
              管理员（不受端点权限限制）
            </label>
          </div>
        </Modal>
      )}

      {/* 重置密码 */}
      {resetTarget && (
        <Modal
          title={`重置 ${resetTarget.username} 的密码`}
          width={420}
          onClose={() => { setResetTarget(null); setResetPwd("") }}
          footer={
            <>
              <Button onClick={() => { setResetTarget(null); setResetPwd("") }}>取消</Button>
              <Button variant="primary" onClick={doReset} disabled={busy || resetPwd.length < 8}>
                {busy ? <Spinner size={12} /> : "重置"}
              </Button>
            </>
          }
        >
          <Field label="新密码" required hint="不少于 8 位（管理员重置无需旧密码）">
            <Input type="password" value={resetPwd} onChange={(e) => setResetPwd(e.target.value)} />
          </Field>
        </Modal>
      )}

      {/* 权限矩阵 */}
      {permTarget && (
        <Modal
          title={`${permTarget.username} 的权限`}
          width={560}
          onClose={() => setPermTarget(null)}
          footer={<Button onClick={() => setPermTarget(null)}>关闭</Button>}
        >
          {permTarget.builtin ? (
            <div className="empty">
              <div className="empty-title">root 为内置管理员</div>
              <div>不受端点权限开关限制，无需配置。</div>
            </div>
          ) : (
            <PermMatrix username={permTarget.username} readOnly={!isAdmin} onClose={() => setPermTarget(null)} />
          )}
        </Modal>
      )}

      {/* 删除确认 */}
      {del && (
        <Confirm
          title="删除账户"
          message={`确认删除账户「${del.username}」？该账户的会话将立即失效，此操作不可撤销。`}
          danger
          confirmText="删除"
          busy={busy}
          onConfirm={doDelete}
          onClose={() => setDel(null)}
        />
      )}
    </div>
  )
}
