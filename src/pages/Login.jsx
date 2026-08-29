import { useState } from "react"
import { Link, useRoute } from "../lib/router"
import { Button, Field, Input, Modal, PageHead, Spinner, toast, toastError } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { changePassword, clearAccountToken, getAccountToken, login } from "../lib/api"

/**
 * 账户登录页（节点账户系统，独立于节点密钥 apikey）。
 * 登录成功 → 存会话 token；root 首次登录（mustChangePassword）强制改密。
 */
export default function Login() {
  const { navigate } = useRoute()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [mustChange, setMustChange] = useState(null) // { username, oldPassword }
  const [newPwd, setNewPwd] = useState("")

  const doLogin = async (e) => {
    e?.preventDefault()
    setBusy(true)
    try {
      const out = await login(username.trim(), password)
      if (out?.mustChangePassword) {
        // root 首次登录：强制改密（oldPassword = 刚才的凭证）
        setMustChange({ username: out.username ?? username.trim(), oldPassword: password })
      } else {
        toast(`欢迎，${out?.username ?? username}`)
        navigate("/accounts")
      }
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doChange = async () => {
    setBusy(true)
    try {
      await changePassword(mustChange.oldPassword, newPwd)
      toast("密码已更新，请用新密码重新登录")
      setMustChange(null)
      setPassword("")
      setNewPwd("")
      navigate("/accounts")
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  // 已有 token：提示可直接进入
  if (getAccountToken()) {
    return (
      <div>
        <PageHead eyebrow="ACCOUNTS" title="账户登录" />
        <Card>
          <CardContent style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
            <div style={{ fontSize: 13, color: "var(--muted)" }}>当前已有账户会话。</div>
            <div style={{ display: "flex", gap: 8 }}>
              <Button variant="primary" render={<Link to="/accounts" />}>进入账户管理</Button>
              <Button variant="ghost" onClick={() => { clearAccountToken(); toast("已清除本地会话") }}>
                清除本地会话
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 420 }}>
      <PageHead
        eyebrow="ACCOUNTS"
        title="账户登录"
        desc="节点账户系统 · 独立于节点密钥（apikey），支持多账户与端点级权限控制"
      />

      <Card>
        <CardContent>
          <form onSubmit={doLogin} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="用户名" required>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="root 或其他账户" autoFocus autoComplete="username" />
            </Field>
            <Field label="密码" required hint="root 首次登录使用节点配对码 / 固定密钥">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            <Button type="submit" variant="primary" disabled={busy || !username || !password}>
              {busy ? <Spinner size={12} /> : "登录"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 首次登录强制改密 */}
      {mustChange && (
        <Modal
          title={`设置 ${mustChange.username} 的新密码`}
          width={400}
          onClose={() => { setMustChange(null); clearAccountToken() }}
          footer={
            <>
              <Button onClick={() => { setMustChange(null); clearAccountToken() }}>稍后再说（登出）</Button>
              <Button variant="primary" onClick={doChange} disabled={busy || newPwd.length < 8}>
                {busy ? <Spinner size={12} /> : "确认修改"}
              </Button>
            </>
          }
        >
          <Field label="新密码" required hint="不少于 8 位。首次登录必须修改密码后才能进行其他操作。">
            <Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} autoFocus />
          </Field>
        </Modal>
      )}
    </div>
  )
}
