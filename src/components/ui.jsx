import { createContext, useCallback, useContext, useMemo, useState } from "react"
import { toast as sonnerToast } from "sonner"
import { Loader2Icon, TriangleAlertIcon } from "lucide-react"
import { statusInfo } from "../lib/format"
import { cn } from "@/lib/utils"
import { Button as ShadButton } from "@/components/ui/button"
import { Input as ShadInput } from "@/components/ui/input"
import { Textarea as ShadTextarea } from "@/components/ui/textarea"
import { Label as ShadLabel } from "@/components/ui/label"
import { Badge as ShadBadge } from "@/components/ui/badge"
import { Progress as ShadProgress } from "@/components/ui/progress"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Tabs as ShadTabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/* ============ Toast（sonner） ============ */

export function toast(message, type = "ok", ttl = 3600) {
  const msg = String(message)
  if (type === "err") sonnerToast.error(msg, { duration: ttl })
  else if (type === "warn") sonnerToast.warning(msg, { duration: ttl })
  else sonnerToast.success(msg, { duration: ttl })
}

/** 把 ApiError/普通错误转成 toast 并返回友好文案 */
export function toastError(err, fallback = "操作失败") {
  const msg = err?.message || err || fallback
  toast(msg, "err")
  return msg
}

/* ============ 基础元素（shadcn 封装，保持原 API） ============ */

const BTN_VARIANTS = {
  "": "secondary",
  primary: "default",
  danger: "destructive",
  ghost: "ghost",
  // 语义色：仅作用于单个按钮，不改主题令牌
  run: "secondary",
}

export function Button({ variant = "", size = "", className = "", children, ...rest }) {
  const v = BTN_VARIANTS[variant] ?? "secondary"
  const s = size === "xs" ? "xs" : size === "sm" ? "sm" : "default"
  const runCls = variant === "run" ? "border-emerald-500/40 text-emerald-600 hover:text-emerald-500" : ""
  return (
    <ShadButton variant={v} size={s} className={cn(runCls, className)} {...rest}>
      {children}
    </ShadButton>
  )
}

export function Field({ label, hint, children, required }) {
  return (
    <div className="grid gap-1.5">
      <ShadLabel className="text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive"> *</span>}
      </ShadLabel>
      {children}
      {hint && <p className="text-xs text-muted-foreground/70">{hint}</p>}
    </div>
  )
}

export function Input(props) {
  return <ShadInput {...props} />
}

// 原生 <option> 兼容封装：把 option 子元素翻译成 shadcn SelectItem
export function Select({ children, value, onChange, placeholder, className, ...rest }) {
  const options = Array.isArray(children) ? children : children ? [children] : []
  const items = options.filter((o) => o && o.type === "option")
  const toKey = (v) => (v === "" || v == null ? "__empty__" : String(v))
  const val = toKey(value)
  // 触发器标签由 option 文案映射（Base UI 在下拉未挂载时解析不到 item 标签）
  const labelFor = (v) => {
    const opt = items.find((o) => toKey(o.props.value) === v)
    if (!opt) return placeholder ?? ""
    return typeof opt.props.children === "string" ? opt.props.children : placeholder ?? ""
  }
  return (
    <SelectRoot
      value={val}
      onValueChange={(v) => {
        const raw = v === "__empty__" ? "" : v
        const ev = { target: { value: raw } }
        onChange?.(ev)
      }}
      {...rest}
    >
      <SelectTrigger className={cn("w-full", className)}>
        <SelectValue>{(cur) => labelFor(cur)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={String(o.props.value ?? o.props.children)} value={toKey(o.props.value)}>
            {o.props.children}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  )
}

export function Textarea(props) {
  return <ShadTextarea {...props} />
}

export function Dot({ code, title }) {
  const s = statusInfo(code)
  return <span className={`dot ${s.cls}`} title={title ?? s.text} />
}

const BADGE_CLS = {
  run: "text-emerald-600 bg-emerald-500/10 border-emerald-500/30",
  stop: "text-muted-foreground bg-muted/60",
  busy: "text-amber-600 bg-amber-500/10 border-amber-500/30",
  stopx: "text-red-600 bg-red-500/10 border-red-500/30",
  info: "text-sky-600 bg-sky-500/10 border-sky-500/30",
  brand: "text-orange-600 bg-orange-500/10 border-orange-500/30",
}

export function StatusBadge({ code }) {
  const s = statusInfo(code)
  return (
    <ShadBadge variant="outline" className={cn("gap-1.5", BADGE_CLS[s.cls])}>
      <span className={`dot ${s.cls}`} />
      {s.text}
    </ShadBadge>
  )
}

export function Progress({ value, running }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0))
  return <ShadProgress value={v} className="h-1.5" />
}

export function Spinner({ size = 14 }) {
  return <Loader2Icon className="animate-spin text-muted-foreground" style={{ width: size, height: size }} />
}

export function Empty({ title = "暂无数据", desc, action }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {desc && <div style={{ marginBottom: 12 }}>{desc}</div>}
      {action}
    </div>
  )
}

/* ============ 弹窗 ============ */

export function Modal({ title, onClose, footer, children, width }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent style={width ? { maxWidth: width } : undefined} className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}

export function Confirm({ title, message, confirmText = "确认", danger, onConfirm, onClose, busy }) {
  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose?.()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="whitespace-pre-wrap">{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onClose}>取消</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              onConfirm?.()
            }}
            disabled={busy}
            variant={danger ? "destructive" : undefined}
          >
            {busy ? <Spinner size={14} /> : confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ============ 标签页 ============ */

export function Tabs({ tabs, active, onChange }) {
  return (
    <ShadTabs value={active ?? tabs[0]?.id} onValueChange={(v) => v && onChange?.(v)}>
      <div className="w-full border-b">
        <TabsList variant="line" className="rounded-none">
          {tabs.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="px-3">
              {t.label}
              {t.count != null && <span className="ml-1.5 text-xs text-muted-foreground">{t.count}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </ShadTabs>
  )
}

/* ============ 页面头部 / 错误卡 ============ */

export function PageHead({ eyebrow, title, desc, actions }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, marginBottom: 16, flexWrap: "wrap" }}>
      <div>
        {eyebrow && <div className="h-eyebrow" style={{ marginBottom: 6 }}>{eyebrow}</div>}
        <div className="h-title">{title}</div>
        {desc && <div style={{ color: "var(--muted)", marginTop: 6, fontSize: 12.5 }}>{desc}</div>}
      </div>
      {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>{actions}</div>}
    </div>
  )
}

export function ErrorCard({ error, retry }) {
  return (
    <Alert variant="destructive" className="mb-4">
      <TriangleAlertIcon className="size-4" />
      <AlertTitle>出错了</AlertTitle>
      <AlertDescription className="flex items-center gap-2 break-all">
        <span className="flex-1">{String(error?.message || error)}</span>
        {retry && (
          <ShadButton variant="destructive" size="xs" onClick={retry}>
            重试
          </ShadButton>
        )}
      </AlertDescription>
    </Alert>
  )
}

/* ============ 上下文：面板全局数据 ============ */

export const PanelCtx = createContext({ instances: null, refresh: async () => {} })

export function usePanel() {
  return useContext(PanelCtx)
}

// 表单辅助：收集字段
export function useForm(initial = {}) {
  const [values, setValues] = useState(initial)
  const set = useCallback((name, v) => setValues((s) => ({ ...s, [name]: v })), [])
  const bind = (name) => ({
    value: values[name] ?? "",
    onChange: (e) => set(name, e.target.value),
  })
  const bindChecked = (name) => ({
    checked: !!values[name],
    onChange: (e) => set(name, e.target.checked),
  })
  return { values, set, bind, bindChecked, setValues }
}

// 勾选集合
export function useSelection(items = []) {
  const [sel, setSel] = useState(new Set())
  const all = items.length > 0 && items.every((i) => sel.has(i))
  const toggleAll = () => setSel(all ? new Set() : new Set(items))
  const toggle = (i) =>
    setSel((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })
  return { sel, setSel, all, toggleAll, toggle }
}

// 统计图 mini：简单 sparkline SVG
export function Spark({ points, color = "var(--brand)", width = 120, height = 28 }) {
  const memo = useMemo(() => {
    if (!points || points.length < 2) return null
    const max = Math.max(...points, 1)
    const min = Math.min(...points, 0)
    const range = max - min || 1
    const step = width / (points.length - 1)
    return points
      .map((p, i) => `${i * step},${height - 2 - ((p - min) / range) * (height - 4)}`)
      .join(" ")
  }, [points, width, height])
  if (!memo) return null
  return (
    <svg width={width} height={height} style={{ display: "block" }} aria-hidden="true">
      <polyline points={memo} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
