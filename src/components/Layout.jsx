import { useMemo } from "react"
import { Link, useRoute } from "../lib/router"
import { usePanel } from "./ui"
import { useConn, useAccount } from "../lib/hooks"
import { logout as apiLogout } from "../lib/api"
import { toast } from "./ui"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { TriangleAlertIcon } from "lucide-react"

/* ============================================================
   虹膜状态环 —— 面板签名元素
   一个细环展示 running/total 实例比例，中心是运行数。
   节点离线时环变红并断裂。
   ============================================================ */
export function StatusRing({ size = 92, stroke = 3.5 }) {
  const { instances, nodeError, overview } = usePanel()
  const r = (size - stroke * 2) / 2
  const C = 2 * Math.PI * r

  const counts = useMemo(() => {
    const list = Array.isArray(instances) ? instances : []
    const total = list.length
    const running = list.filter((i) => Number(i.status) === 3).length
    return { total, running }
  }, [instances])

  const offline = !!nodeError && !overview
  const frac = counts.total ? counts.running / counts.total : 0

  const color = offline ? "var(--stop)" : counts.running > 0 ? "var(--run)" : "var(--brand)"
  const dash = offline
    ? `${C * 0.75} ${C * 0.25}`
    : counts.running > 0
      ? `${C * frac} ${C * (1 - frac)}`
      : `${C * 0.03} ${C * 0.97}`

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`实例运行 ${counts.running} / 共 ${counts.total}`}
    >
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={dash}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{
          transition: "stroke-dasharray 0.6s ease, stroke 0.4s ease",
          filter: offline ? "none" : `drop-shadow(0 0 4px ${color})`,
        }}
      />
      {/* 刻度：12 点钟方向一点 */}
      <circle cx={size / 2} cy={stroke} r={1.4} fill="var(--dim)" />
      <text
        x={size / 2}
        y={size / 2 + 1}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={offline ? "var(--stop)" : "var(--ink)"}
        style={{ fontSize: counts.total > 99 ? 15 : 19, fontWeight: 700, fontFamily: "var(--mono)" }}
      >
        {offline ? "!" : counts.running}
      </text>
      <text
        x={size / 2}
        y={size / 2 + 17}
        textAnchor="middle"
        fill="var(--dim)"
        style={{ fontSize: 9, letterSpacing: "0.18em", fontFamily: "var(--mono)" }}
      >
        {offline ? "离线" : `/ ${counts.total}`}
      </text>
    </svg>
  )
}

/* ============================================================
   主布局：shadcn Sidebar（桌面可折叠 / 移动端抽屉）+ 内容区
   ============================================================ */

const NAV = [
  { id: "dash", to: "/", label: "总览", icon: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></> },
  { id: "instances", to: "/instances", label: "实例", icon: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></> },
  { id: "containers", to: "/containers", label: "容器", icon: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 9h20M7 2v3M13 2v3M19 2v3" /></> },
  { id: "tunnels", to: "/tunnels", label: "隧道", icon: <><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" /></> },
  { id: "cluster", to: "/cluster", label: "集群", icon: <><circle cx="12" cy="12" r="3" /><circle cx="5" cy="5" r="2.2" /><circle cx="19" cy="5" r="2.2" /><circle cx="5" cy="19" r="2.2" /><circle cx="19" cy="19" r="2.2" /><path d="M7 6.5l2.5 2.5M14.5 15L17 17.5M17 6.5L14.5 9M9.5 14.5L7 17" /></> },
  { id: "vault", to: "/vault", label: "保险库", icon: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></> },
  { id: "audit", to: "/audit", label: "审计", icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" /></> },
  { id: "nodes", to: "/nodes", label: "节点", icon: <><rect x="2" y="3" width="20" height="7" rx="1.5" /><rect x="2" y="14" width="20" height="7" rx="1.5" /><circle cx="6.2" cy="6.5" r="0.9" fill="currentColor" stroke="none" /><circle cx="6.2" cy="17.5" r="0.9" fill="currentColor" stroke="none" /><path d="M10.5 6.5h6M10.5 17.5h6" /></> },
  { id: "settings", to: "/settings", label: "设置", icon: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h0a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h0a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v0a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" /></> },
  { id: "accounts", to: "/accounts", label: "账户", icon: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></> },
]

const TITLES = {
  dash: "总览",
  instances: "实例",
  containers: "容器",
  tunnels: "隧道",
  cluster: "集群",
  vault: "保险库",
  audit: "审计",
  nodes: "节点",
  settings: "设置",
  accounts: "账户",
}

const INSTANCE_TABS = {
  terminal: "终端",
  files: "文件",
  backups: "备份",
  monitor: "监控",
  logs: "日志",
  plugins: "插件",
  settings: "设置",
}

function AppSidebar() {
  const { parts } = useRoute()
  const conn = useConn()
  const { overview, nodeError } = usePanel()
  const { me, hasToken } = useAccount()
  const section = parts[0] || "dash"
  const active = NAV.find((n) => n.id === section)?.id ?? "dash"
  const online = !!overview

  return (
    <Sidebar collapsible="icon">
      {/* 品牌 + 虹膜环（折叠成图标模式时整体隐藏） */}
      <SidebarHeader className="md:group-data-[collapsible=icon]:hidden">
        <Link
          to="/"
          title="回到总览"
          className="flex flex-col items-center gap-2 py-2 no-underline outline-none"
        >
          <StatusRing />
          <span className="text-[15px] font-bold tracking-[0.14em] text-sidebar-foreground">
            IriX<span className="text-(--brand)">-</span>web
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((n) => (
                <SidebarMenuItem key={n.id}>
                  <SidebarMenuButton
                    render={<Link to={n.to} />}
                    isActive={active === n.id}
                    tooltip={n.label}
                    aria-current={active === n.id ? "page" : undefined}
                    size="sm"
                    className="text-(--muted) hover:text-(--ink)"
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      {n.icon}
                    </svg>
                    <span>{n.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* 底部：连接状态 */}
      <SidebarFooter>
        <SidebarSeparator />
        <div className="flex items-center gap-1.5 px-1 text-[11px]" title={conn.saved ? conn.base || "同源" : "尚未添加节点"}>
          <span className={`dot ${!conn.saved ? "stop" : online ? "run" : nodeError ? "stopx" : "busy"}`} />
          <span className="min-w-0 flex-1 truncate text-(--muted) group-data-[collapsible=icon]:hidden">
            {conn.saved ? conn.name : "未添加节点"}
          </span>
        </div>
        <div className="flex items-center justify-between px-1 text-[11px] group-data-[collapsible=icon]:hidden">
          <Link to="/nodes" className="text-(--dim) no-underline hover:text-(--muted) hover:underline">
            节点管理 →
          </Link>
          <Link to="/settings" className="text-(--dim) no-underline hover:text-(--muted) hover:underline">
            面板设置 →
          </Link>
        </div>
        {/* 账户登录态：仅已通过账户系统登录时展示 */}
        {hasToken && me?.username && (
          <>
            <SidebarSeparator />
            <div className="flex items-center justify-between gap-1.5 px-1 text-[11px] group-data-[collapsible=icon]:hidden">
              <Link
                to="/accounts"
                title="当前账户"
                className="flex min-w-0 items-center gap-1.5 no-underline"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                </svg>
                <span className="min-w-0 truncate text-(--muted)">
                  {me.username}
                  {me.isAdmin ? " · 管理员" : ""}
                </span>
              </Link>
              <button
                type="button"
                title="退出账户登录"
                className="flex-none border-0 bg-transparent p-0 text-(--dim) hover:text-(--stop)"
                onClick={async () => {
                  await apiLogout()
                  toast("已退出账户登录")
                }}
              >
                登出
              </button>
            </div>
          </>
        )}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export function Layout({ children }) {
  const { parts } = useRoute()
  const { overview, nodeError, instances } = usePanel()
  const section = parts[0] || "dash"
  const active = NAV.find((n) => n.id === section)?.id ?? "dash"

  // 头部面包屑：实例详情显示昵称 + 标签页名（而不是一长串 UUID）
  const crumb = useMemo(() => {
    if (section !== "instances" || !parts[1]) return ""
    const inst = (Array.isArray(instances) ? instances : []).find((i) => i.instanceUuid === parts[1])
    const name = inst?.config?.nickname || parts[1].slice(0, 8)
    const tab = parts[2] ? INSTANCE_TABS[parts[2]] ?? parts[2] : ""
    return tab ? `${name} / ${tab}` : name
  }, [section, parts, instances])

  return (
    <TooltipProvider>
      <SidebarProvider className="h-svh">
        <AppSidebar />

        <SidebarInset className="h-svh overflow-hidden">
          {/* 顶栏：移动端抽屉开关 + 面包屑 + 节点指标 */}
          <header className="flex h-[46px] flex-none items-center justify-between border-b border-(--line) bg-(--surface) px-5">
            <div className="flex items-center gap-3">
              <SidebarTrigger className="-ml-1.5 text-(--muted)" />
              <span className="h-eyebrow">{TITLES[active]}</span>
              {crumb && (
                <>
                  <span className="text-(--line-strong)">/</span>
                  <span className="max-w-80 truncate text-xs text-(--muted)">{crumb}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-[11.5px] text-(--dim)">
              {nodeError ? (
                <span className="text-(--stop)" title={String(nodeError.message)}>连接失败</span>
              ) : (
                <span className="mono-num">
                  {overview?.system?.cpuUsage != null ? `CPU ${(Number(overview.system.cpuUsage) * 100).toFixed(0)}%` : ""}
                  {overview?.system?.cpuUsage != null && overview?.system?.memUsage != null ? " · " : ""}
                  {overview?.system?.memUsage != null ? `MEM ${(Number(overview.system.memUsage) * 100).toFixed(0)}%` : ""}
                </span>
              )}
            </div>
          </header>

          {/* key=路由段：切换页面时重挂载内容区，让 page-enter 动效每次切换都播放
              （仅按「栏目/实例」粒度重挂载：同一实例内切换标签页不打断其状态） */}
          <div
            key={`${parts[0] ?? "dash"}/${parts[1] ?? ""}`}
            className="page-enter min-h-0 flex-1 overflow-y-auto px-[22px] pt-5 pb-10"
          >
            {location.protocol === "file:" && (
              <Alert variant="destructive" className="mb-3.5">
                <TriangleAlertIcon className="size-4" />
                <AlertTitle>不能直接双击打开 index.html</AlertTitle>
                <AlertDescription>
                  面板必须通过 HTTP 服务访问（file:// 下浏览器禁止发起 API 请求）。
                  请用 <code>npm run dev</code>（开发）或 <code>npm run preview</code>（预览构建）启动后访问提示的地址。
                </AlertDescription>
              </Alert>
            )}
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
