import { useMemo, useState, useEffect } from "react"
import { Link, useRoute } from "../lib/router"
import { usePanel, toast } from "./ui"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { getNodes, probeBase, setActiveNode } from "../lib/api"
import { useConn, useAccount } from "../lib/hooks"
import { logout as apiLogout } from "../lib/api"
import { ChevronDownIcon, TriangleAlertIcon } from "lucide-react"

/* ============================================================
   主布局：黑色顶部导航（MCSManager 风格）+ 面包屑 + 浅色内容区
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

/* ============================================================
   顶栏节点快切：点当前节点名弹出全部节点，选中即切换
   ============================================================ */
function NodeSwitcher({ online, nodeError }) {
  const conn = useConn()
  const [open, setOpen] = useState(false)
  const [probes, setProbes] = useState({}) // id → "reachable" | "down"
  // 打开期间渲染时直接读取节点列表（localStorage 读取无副作用），关闭时不读
  const nodes = open ? getNodes() : []

  // 打开时并行探测非激活节点可达性
  useEffect(() => {
    if (!open) return
    const targets = getNodes().filter((n) => n.id !== conn.id)
    let alive = true
    Promise.allSettled(targets.map((n) => probeBase(n.base))).then((rs) => {
      if (!alive) return
      const out = {}
      targets.forEach((n, i) => {
        const r = rs[i]
        out[n.id] = r.status === "fulfilled" && r.value.reachable ? "reachable" : "down"
      })
      setProbes(out)
    })
    return () => {
      alive = false
    }
  }, [open, conn.id])

  const doSwitch = (id) => {
    setOpen(false)
    if (id === conn.id) return
    setActiveNode(id)
    toast("已切换节点")
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className="topbar-node-btn"
        title="切换节点"
      >
        <span className={`dot ${!conn.saved ? "stop" : online ? "run" : nodeError ? "stopx" : "busy"}`} />
        <span className="max-w-36 truncate">{conn.saved ? conn.name : "未添加节点"}</span>
        <ChevronDownIcon size={12} className="opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-64 rounded-xl p-1.5">
        <div className="px-2.5 pt-1.5 pb-1 text-[10.5px] font-semibold tracking-[0.18em] text-(--dim)">
          切换节点
        </div>
        <div className="flex flex-col gap-0.5">
          {nodes.map((n) => {
            const active = n.id === conn.id
            const state = active ? (nodeError ? "down" : online ? "reachable" : null) : probes[n.id] ?? null
            return (
              <button
                key={n.id}
                type="button"
                className={`node-pop-item${active ? " active" : ""}`}
                onClick={() => doSwitch(n.id)}
              >
                <span className={`dot ${state === "reachable" ? "run" : state === "down" ? "stopx" : "stop"}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-(--ink)">{n.name}</span>
                  <span className="mono-num block truncate text-[10.5px] text-(--dim)">{n.base || "同源"}</span>
                </span>
                {active && <span className="flex-none text-[10.5px] text-(--brand)">当前</span>}
              </button>
            )
          })}
          {nodes.length === 0 && (
            <div className="px-2.5 py-3 text-center text-[12px] text-(--dim)">还没有节点</div>
          )}
        </div>
        <div className="mt-1 border-t border-(--line) pt-1">
          <Link to="/nodes" className="node-pop-item" onClick={() => setOpen(false)}>
            <span className="text-[12px] text-(--muted)">管理节点 →</span>
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function TopBar() {
  const { parts } = useRoute()
  const conn = useConn()
  const { overview, nodeError } = usePanel()
  const { me, hasToken } = useAccount()
  const section = parts[0] || "dash"
  // 未添加节点时 App fallback 到节点管理页，高亮同步指向「节点」
  const active = conn.saved ? (NAV.find((n) => n.id === section)?.id ?? "dash") : "nodes"
  const online = !!overview

  return (
    <header className="topbar">
      <Link to="/" title="回到总览" className="topbar-logo">
        IriX<span>-</span>web
      </Link>

      <nav className="topbar-nav no-scrollbar" aria-label="主导航">
        {NAV.map((n) => (
          <Link
            key={n.id}
            to={n.to}
            className={`topbar-link${active === n.id ? " active" : ""}`}
            aria-current={active === n.id ? "page" : undefined}
          >
            <svg
              width="14"
              height="14"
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
          </Link>
        ))}
      </nav>

      <div className="topbar-meta">
        <NodeSwitcher online={online} nodeError={nodeError} />
        {nodeError ? (
          <span className="text-(--stop)" title={String(nodeError.message)}>连接失败</span>
        ) : (
          <span className="mono-num hidden lg:inline">
            {overview?.system?.cpuUsage != null ? `CPU ${(Number(overview.system.cpuUsage) * 100).toFixed(0)}%` : ""}
            {overview?.system?.cpuUsage != null && overview?.system?.memUsage != null ? " · " : ""}
            {overview?.system?.memUsage != null ? `MEM ${(Number(overview.system.memUsage) * 100).toFixed(0)}%` : ""}
          </span>
        )}
        {hasToken && me?.username && (
          <span className="flex items-center gap-2">
            <Link to="/accounts" title="当前账户" className="max-w-32 truncate">
              {me.username}
              {me.isAdmin ? " · 管理员" : ""}
            </Link>
            <button
              type="button"
              title="退出账户登录"
              className="border-0 bg-transparent p-0 text-(--topbar-dim) hover:text-white"
              onClick={async () => {
                await apiLogout()
                toast("已退出账户登录")
              }}
            >
              登出
            </button>
          </span>
        )}
      </div>
    </header>
  )
}

export function Layout({ children }) {
  const { parts } = useRoute()
  const conn = useConn()
  const { instances } = usePanel()
  const section = parts[0] || "dash"
  // 未添加任何节点时 App 会 fallback 到节点管理页：导航高亮与面包屑同步指向「节点」
  const active = conn.saved ? (NAV.find((n) => n.id === section)?.id ?? "dash") : "nodes"

  // 面包屑：管理面板 / 栏目 / 实例昵称 + 标签页（实例详情不显示 UUID）
  const crumbTail = useMemo(() => {
    if (!conn.saved || section !== "instances" || !parts[1]) return ""
    const inst = (Array.isArray(instances) ? instances : []).find((i) => i.instanceUuid === parts[1])
    const name = inst?.config?.nickname || parts[1].slice(0, 8)
    const tab = parts[2] ? INSTANCE_TABS[parts[2]] ?? parts[2] : ""
    return tab ? `${name} / ${tab}` : name
  }, [conn.saved, section, parts, instances])

  return (
    <div className="flex h-svh flex-col bg-(--bg)">
      <TopBar />

      {/* 面包屑 */}
      <div className="crumb-bar">
        <div className="flex min-w-0 items-center">
          <Link to="/">管理面板</Link>
          <span className="crumb-sep">/</span>
          <Link to={NAV.find((n) => n.id === active)?.to ?? "/"}>{TITLES[active]}</Link>
          {crumbTail && (
            <>
              <span className="crumb-sep">/</span>
              <span className="max-w-96 truncate text-(--muted)">{crumbTail}</span>
            </>
          )}
        </div>
      </div>

      {/* key=路由段：切换页面时重挂载内容区，让 page-enter 动效每次切换都播放 */}
      <main
        key={`${parts[0] ?? "dash"}/${parts[1] ?? ""}`}
        className="page-enter min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-10"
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
      </main>
    </div>
  )
}
