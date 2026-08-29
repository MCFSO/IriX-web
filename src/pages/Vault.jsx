import { useCallback, useEffect, useState } from "react"
import { Button, ErrorCard, Field, Input, Modal, PageHead, Progress, Spinner, toast, toastError } from "../components/ui"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { buildUrl, get, getConn, getVaultToken, post, setVaultToken } from "../lib/api"
import { importPrivateKey, parsePem, signMessage, totpNow } from "../lib/totp"
import { usePoll } from "../lib/hooks"

/* ============ 状态展示 ============ */

export default function Vault() {
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const out = await get("/api/vault/status")
      setStatus(out ?? {})
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (error && !status) {
    return (
      <div>
        <PageHead eyebrow="VAULT" title="保险库" />
        <ErrorCard error={error} retry={load} />
      </div>
    )
  }
  if (!status) {
    return (
      <div>
        <PageHead eyebrow="VAULT" title="保险库" />
        <div className="empty" style={{ padding: "12vh 0" }}><Spinner /> 查询保险库状态…</div>
      </div>
    )
  }

  let body
  if (!status.enabled) body = <NotEnabled />
  else if (!status.initialized) body = <InitWizard onDone={load} />
  else if (status.locked) body = <UnlockForm onDone={load} />
  else body = <Unlocked onStatus={status} onChanged={load} />

  return (
    <div>
      <PageHead
        eyebrow="VAULT"
        title="保险库"
        desc={
          !status.enabled
            ? "节点未启用加密保险库"
            : !status.initialized
              ? "已启用 · 等待初始化"
              : status.locked
                ? "已初始化 · 已锁定"
                : `已解锁 · ${status.user}`
        }
      />
      {error && <ErrorCard error={error} retry={load} />}
      {body}
    </div>
  )
}

function NotEnabled() {
  return (
    <Card>
      <CardContent style={{ lineHeight: 1.9 }}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>节点未启用加密保险库</div>
        <div style={{ color: "var(--muted)", fontSize: 12.5 }}>
          保险库为节点数据提供「TOTP + 密码 + 证书签名」三重认证的加密存储。
          启用方式：以 <code style={{ color: "var(--info)" }}>irix-node -tls-mode auto -vault</code> 启动节点
          （强制要求 TLS）。重启节点后此页会变为初始化向导。
        </div>
      </CardContent>
    </Card>
  )
}

/* ============ 初始化向导 ============ */

function InitWizard({ onDone }) {
  const [step, setStep] = useState(1)
  const [user, setUser] = useState("admin")
  const [password, setPassword] = useState("")
  const [initData, setInitData] = useState(null) // {initToken, totpSecret, otpauthURI, recoveryToken}
  const [totp, setTotp] = useState("")
  const [certPem, setCertPem] = useState("")
  const [busy, setBusy] = useState(false)

  const doInit = async () => {
    setBusy(true)
    try {
      const out = await post("/api/vault/init", { user: user.trim(), password })
      setInitData(out)
      setStep(2)
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doVerifyTotp = async () => {
    setBusy(true)
    try {
      await post("/api/vault/totp/verify", { code: totp.trim() }, { vaultToken: initData.initToken })
      toast("TOTP 绑定成功")
      setStep(3)
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doCert = async () => {
    setBusy(true)
    try {
      const blocks = parsePem(certPem)
      if (!blocks.CERTIFICATE) throw new Error("PEM 中未找到 CERTIFICATE 证书块")
      if (!blocks["PRIVATE KEY"] && !blocks["RSA PRIVATE KEY"]) throw new Error("PEM 中未找到私钥块（请提供包含证书与未加密私钥的 PEM）")
      const key = await importPrivateKey(certPem)
      const chal = await post("/api/vault/challenge", { purpose: "cert-bind" })
      const signature = await signMessage(key, "IRIX-VAULT-CERT-BIND:1:" + chal.challenge)
      const certOut = `-----BEGIN CERTIFICATE-----\n${blocks.CERTIFICATE.match(/.{1,64}/g).join("\n")}\n-----END CERTIFICATE-----\n`
      const res = await post(
        "/api/vault/cert",
        { certPem: certOut, challengeId: chal.challengeId, signature },
        { vaultToken: initData.initToken },
      )
      toast(`证书已绑定（指纹 ${res.fingerprint.slice(0, 16)}…）`)
      setStep(4)
      onDone?.()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card style={{ maxWidth: 640 }}>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="h-title" style={{ fontSize: 12 }}>初始化保险库</CardTitle>
        <Badge variant="outline" className="text-orange-400 bg-orange-400/10 border-orange-400/30">步骤 {step} / 4</Badge>
      </CardHeader>
      <CardContent style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {step === 1 && (
          <>
            <Field label="用户名" required>
              <Input value={user} onChange={(e) => setUser(e.target.value)} />
            </Field>
            <Field label="密码" required hint="≥12 位，须含大写、小写与数字">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
            </Field>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="primary" onClick={doInit} disabled={busy || !user.trim() || !password}>{busy ? <Spinner size={12} /> : "初始化"}</Button>
            </div>
          </>
        )}

        {step === 2 && initData && (
          <>
            <div style={{ fontSize: 12.5, lineHeight: 1.8 }}>
              <div style={{ fontWeight: 600, marginBottom: 8, color: "var(--run)" }}>初始化成功 —— 请立即保存以下凭据：</div>
              <dl className="kv">
                <dt>TOTP 密钥</dt>
                <dd className="mono-num" style={{ fontSize: 11.5 }}>{initData.totpSecret}</dd>
                <dt>当前验证码</dt>
                <dd className="mono-num"><LiveTotp secret={initData.totpSecret} /></dd>
                <dt>恢复令牌</dt>
                <dd>
                  <span className="mono-num" style={{ fontSize: 11, color: "var(--stop)", wordBreak: "break-all" }}>{initData.recoveryToken}</span>
                  <div style={{ color: "var(--dim)", fontSize: 11, marginTop: 4 }}>
                    ⚠ 仅显示这一次。丢失后只能删除节点 vault 目录重新初始化。
                  </div>
                </dd>
                <dt>绑定 URI</dt>
                <dd className="mono-num" style={{ fontSize: 10.5, wordBreak: "break-all" }}>{initData.otpauthURI}</dd>
              </dl>
            </div>
            <Field label="TOTP 验证码" hint="把 otpauthURI 扫码进认证器（或手动输入上面的密钥），输入当前 6 位验证码完成绑定">
              <Input value={totp} onChange={(e) => setTotp(e.target.value)} maxLength={6} placeholder="123456" />
            </Field>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="primary" onClick={doVerifyTotp} disabled={busy || totp.trim().length !== 6}>{busy ? <Spinner size={12} /> : "验证并绑定 TOTP"}</Button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.8 }}>
              最后一步：绑定客户端证书。粘贴一份 <b>同时包含证书（CERTIFICATE）与未加密 RSA 私钥（PRIVATE KEY / RSA PRIVATE KEY）</b> 的 PEM 文件内容。
              解锁保险库时需要用该私钥对随机挑战签名 —— 请妥善保管。
            </div>
            <Field label="PEM（证书 + 私钥）">
              <textarea className="code-editor" style={{ minHeight: 200 }} value={certPem} onChange={(e) => setCertPem(e.target.value)} spellCheck={false} placeholder={"-----BEGIN CERTIFICATE-----\n…\n-----END CERTIFICATE-----\n-----BEGIN PRIVATE KEY-----\n…"} />
            </Field>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="primary" onClick={doCert} disabled={busy || !certPem.trim()}>{busy ? <Spinner size={12} /> : "签名并绑定证书"}</Button>
            </div>
          </>
        )}

        {step === 4 && (
          <div style={{ padding: "24px 0", textAlign: "center" }}>
            <span className="dot run" style={{ width: 12, height: 12, marginRight: 8 }} />
            <span style={{ fontWeight: 600 }}>保险库初始化完成，现在可以解锁使用了</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function LiveTotp({ secret }) {
  const [code, setCode] = useState("------")
  const [remain, setRemain] = useState(30)
  useEffect(() => {
    let alive = true
    const tick = async () => {
      const now = Date.now()
      if (alive) {
        setCode(await totpNow(secret, now))
        setRemain(30 - (Math.floor(now / 1000) % 30))
      }
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [secret])
  return (
    <>
      {code} <span style={{ color: "var(--dim)", fontSize: 11 }}>（{remain}s 后更新）</span>
    </>
  )
}

/* ============ 解锁 ============ */

function UnlockForm({ onDone }) {
  const [user, setUser] = useState("admin")
  const [password, setPassword] = useState("")
  const [totp, setTotp] = useState("")
  const [pem, setPem] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [needNew, setNeedNew] = useState(false)
  const [busy, setBusy] = useState(false)

  const unlock = async () => {
    setBusy(true)
    try {
      const key = await importPrivateKey(pem)
      const chal = await post("/api/vault/challenge", { purpose: "unlock" })
      const signature = await signMessage(key, "IRIX-VAULT-UNLOCK:1:" + chal.challenge)
      const res = await post("/api/vault/unlock", {
        user: user.trim(),
        password,
        totp: totp.trim(),
        challengeId: chal.challengeId,
        signature,
        ...(needNew && newPassword ? { newPassword } : {}),
      })
      setVaultToken(res.sessionToken)
      toast(`保险库已解锁（会话 ${Math.round((res.expiresIn ?? 0) / 60)} 分钟空闲超时）`)
      onDone?.()
    } catch (err) {
      const msg = String(err?.message ?? "")
      setNeedNew(/密码已过期|newPassword/.test(msg))
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card style={{ maxWidth: 640 }}>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="h-title" style={{ fontSize: 12 }}>解锁保险库</CardTitle>
        <Badge variant="outline">TOTP + 密码 + 证书签名</Badge>
      </CardHeader>
      <CardContent style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <Field label="用户名" required>
            <Input value={user} onChange={(e) => setUser(e.target.value)} autoFocus />
          </Field>
          <Field label="TOTP 验证码" required hint="认证器应用中的 6 位数字">
            <Input value={totp} onChange={(e) => setTotp(e.target.value)} maxLength={6} placeholder="123456" />
          </Field>
        </div>
        <Field label="密码" required>
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {needNew && (
          <Field label="新密码" hint="当前密码已过期，须在同一次解锁中设置新密码（≥12 位，含大小写与数字）">
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </Field>
        )}
        <Field label="客户端证书 PEM（含未加密 RSA 私钥）" hint="用于对解锁挑战签名；不会上传保存">
          <textarea className="code-editor" style={{ minHeight: 150 }} value={pem} onChange={(e) => setPem(e.target.value)} spellCheck={false} placeholder={"-----BEGIN PRIVATE KEY-----\n…"} />
        </Field>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button variant="primary" onClick={unlock} disabled={busy || !user.trim() || !password || totp.trim().length !== 6 || !pem.trim()}>
            {busy ? <Spinner size={12} /> : "解锁"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

/* ============ 已解锁 ============ */

function Unlocked({ onStatus, onChanged }) {
  const users = usePoll(() => get("/api/vault/users"), 15000, [])
  const migrate = usePoll(() => get("/api/vault/migrate/status").catch(() => null), 5000, [])
  const [pwdOpen, setPwdOpen] = useState(false)
  const [oldPwd, setOldPwd] = useState("")
  const [newPwd, setNewPwd] = useState("")
  const [busy, setBusy] = useState(false)

  const lock = async () => {
    try {
      await post("/api/vault/lock")
      setVaultToken("")
      toast("保险库已锁定")
      onChanged?.()
    } catch (err) {
      toastError(err)
    }
  }

  const changePwd = async () => {
    setBusy(true)
    try {
      await post("/api/vault/password", { oldPassword: oldPwd, newPassword: newPwd })
      toast("密码已修改")
      setPwdOpen(false)
      setOldPwd("")
      setNewPwd("")
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const doMigrate = async () => {
    try {
      const res = await post("/api/vault/migrate")
      toast(res.completed ? "数据已全部在加密层" : "迁移已在后台启动")
      onChanged?.()
    } catch (err) {
      toastError(err)
    }
  }

  const doBackup = async () => {
    try {
      // 二进制流下载不走 JSON 信封：认证凭据全部放请求头（不进 URL）
      const headers = { "X-Vault-Token": getVaultToken() }
      const c = getConn()
      if (c.apikey) headers["X-Api-Key"] = c.apikey
      const resp = await fetch(buildUrl("/api/vault/backup", c), { headers })
      if (!resp.ok) throw new Error(`备份失败（HTTP ${resp.status}）`)
      const blob = await resp.blob()
      const a = document.createElement("a")
      a.href = URL.createObjectURL(blob)
      a.download = `irix-vault-backup-${Math.floor(Date.now() / 1000)}.zip`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (err) {
      toastError(err)
    }
  }

  const ms = migrate.data

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 860 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button variant="danger" onClick={lock}>立即锁定</Button>
        <Button onClick={() => setPwdOpen(true)}>修改密码</Button>
        <Button onClick={doMigrate} disabled={ms?.phase === 3}>启动数据迁移</Button>
        <Button onClick={doBackup}>导出加密备份包</Button>
        <span style={{ alignSelf: "center", fontSize: 11.5, color: "var(--dim)" }}>
          当前会话：{onStatus.user} · 剩余 {onStatus.expiresIn != null ? `${Math.round(onStatus.expiresIn / 60)} 分钟` : "—"}
          {onStatus.passwordExpired ? " · 密码已过期" : ""}
        </span>
      </div>

      {onStatus.passwordExpired && (
        <Card style={{ borderColor: "rgba(255,196,107,0.45)" }}>
          <CardContent style={{ color: "var(--warn)", fontSize: 12.5 }}>
            ⚠ 密码已过期，请尽快点击「修改密码」设置新密码。
          </CardContent>
        </Card>
      )}

      {ms && ms.phase !== 3 && (
        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle className="h-title" style={{ fontSize: 12 }}>数据迁移</CardTitle></CardHeader>
          <CardContent style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className={`dot ${ms.running ? "busy" : "stop"}`} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12.5, marginBottom: 6 }}>
                阶段 {ms.phase}（{ms.phase === 1 ? "实例列表加密" : "文件树加密"}）
                {ms.running ? " · 进行中…" : " · 未运行"}
              </div>
              {ms.total > 0 && <Progress value={(ms.done / ms.total) * 100} />}
              <div style={{ fontSize: 11.5, color: "var(--dim)", marginTop: 6 }} className="mono-num">
                {ms.done} / {ms.total} 文件 · {(ms.bytes / 1048576).toFixed(1)} MB
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="h-title" style={{ fontSize: 12 }}>用户</CardTitle>
          <Badge variant="outline">{users.data?.users?.length ?? 0}</Badge>
        </CardHeader>
        {users.error ? (
          <CardContent><ErrorCard error={users.error} retry={users.refresh} /></CardContent>
        ) : !users.data ? (
          <div className="empty"><Spinner /> 加载中…</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>用户名</TableHead>
                <TableHead style={{ width: 120 }}>TOTP</TableHead>
                <TableHead>证书指纹</TableHead>
                <TableHead style={{ width: 200 }}>创建时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.data.users.map((u) => (
                <TableRow key={u.name}>
                  <TableCell style={{ fontWeight: 600 }}>{u.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={u.totpBound ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/30" : "text-red-400 bg-red-400/10 border-red-400/30"}>
                      {u.totpBound ? "已绑定" : "未绑定"}
                    </Badge>
                  </TableCell>
                  <TableCell className="mono-num" style={{ fontSize: 11, color: "var(--dim)" }}>{u.certFingerprint || "—"}</TableCell>
                  <TableCell style={{ fontSize: 11.5, color: "var(--dim)" }}>{u.createdAt ? new Date(u.createdAt).toLocaleString("zh-CN", { hour12: false }) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {pwdOpen && (
        <Modal title="修改密码" onClose={() => setPwdOpen(false)} width={440}
          footer={<><Button onClick={() => setPwdOpen(false)}>取消</Button><Button variant="primary" onClick={changePwd} disabled={busy || !oldPwd || !newPwd}>{busy ? <Spinner size={12} /> : "修改密码"}</Button></>}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="旧密码" required>
              <Input type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
            </Field>
            <Field label="新密码" required hint="≥12 位，须含大写、小写与数字">
              <Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  )
}
