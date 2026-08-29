import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { RouterProvider, useRoute } from "./lib/router"
import { get, getConn, subscribeConn } from "./lib/api"
import { useConn } from "./lib/hooks"
import { PanelCtx } from "./components/ui"
import { Toaster } from "@/components/ui/sonner"
import { Layout } from "./components/Layout"
import Dashboard from "./pages/Dashboard"
import Instances from "./pages/Instances"
import InstanceDetail from "./pages/InstanceDetail"
import Containers from "./pages/Containers"
import Tunnels from "./pages/Tunnels"
import Cluster from "./pages/Cluster"
import Vault from "./pages/Vault"
import Settings from "./pages/Settings"
import Audit from "./pages/Audit"
import Nodes from "./pages/Nodes"
import Accounts from "./pages/Accounts"
import Login from "./pages/Login"

/* 全局面板数据：实例列表 + 节点概览 + 自采样 CPU/MEM 历史 */
function PanelProvider({ children }) {
  const [instances, setInstances] = useState(null)
  const [overview, setOverview] = useState(null)
  const [instanceError, setInstanceError] = useState(null)
  const [overviewError, setOverviewError] = useState(null)
  const [history, setHistory] = useState({ cpu: [], mem: [] })
  const historyRef = useRef({ cpu: [], mem: [] })

  const pollInstances = useCallback(async () => {
    const data = await get("/api/service/remote_service_instances?page=1&page_size=300")
    setInstances(Array.isArray(data?.data) ? data.data : [])
    setInstanceError(null)
  }, [])

  const pollOverview = useCallback(async () => {
    const data = await get("/api/overview")
    setOverview(data)
    setOverviewError(null)
    if (data?.system) {
      const h = historyRef.current
      h.cpu = [...h.cpu, Number(data.system.cpuUsage)].slice(-120)
      h.mem = [...h.mem, Number(data.system.memUsage)].slice(-120)
      setHistory({ cpu: [...h.cpu], mem: [...h.mem] })
    }
  }, [])

  useEffect(() => {
    let alive = true
    const timers = []
    const loop = (fn, ms, setErr) => {
      const run = async () => {
        // 未添加任何节点时跳过拉取，但仍继续排下一次定时器（添加节点后自动恢复轮询）
        if (alive && getConn().saved) {
          try {
            await fn()
          } catch (err) {
            if (alive) setErr(err)
          }
        }
        if (alive) timers.push(setTimeout(run, ms))
      }
      run()
    }
    loop(pollInstances, 4000, setInstanceError)
    loop(pollOverview, 8000, setOverviewError)
    return () => {
      alive = false
      for (const t of timers) clearTimeout(t)
    }
  }, [pollInstances, pollOverview])

  // 切换节点：立即清空旧节点数据并重新拉取（轮询循环下一拍也会自动指向新节点）
  useEffect(() => {
    return subscribeConn(() => {
      historyRef.current = { cpu: [], mem: [] }
      setHistory({ cpu: [], mem: [] })
      setInstances(null)
      setOverview(null)
      setInstanceError(null)
      setOverviewError(null)
      pollInstances().catch(() => {})
      pollOverview().catch(() => {})
    })
  }, [pollInstances, pollOverview])

  const refresh = useCallback(async () => {
    try {
      await Promise.allSettled([pollInstances(), pollOverview()])
    } catch {
      /* 错误已在 setErr 中处理 */
    }
  }, [pollInstances, pollOverview])

  const nodeError = overviewError ?? instanceError
  const value = useMemo(
    () => ({ instances, overview, instanceError, overviewError, nodeError, history, refresh, setInstances }),
    [instances, overview, instanceError, overviewError, nodeError, history, refresh],
  )
  return <PanelCtx.Provider value={value}>{children}</PanelCtx.Provider>
}

function Shell() {
  const conn = useConn()
  // 没有添加过任何节点：不拦截，直接落在「节点管理」页让用户自行添加
  if (!conn.saved) {
    return (
      <PanelProvider>
        <Layout>
          <Nodes />
        </Layout>
      </PanelProvider>
    )
  }
  return (
    <PanelProvider>
      <ShellInner />
    </PanelProvider>
  )
}

function ShellInner() {
  const { parts } = useRoute()
  const [section, uuid] = parts
  let page
  switch (section) {
    case undefined:
    case "dash":
      page = <Dashboard />
      break
    case "instances":
      page = uuid ? <InstanceDetail key={uuid} uuid={uuid} /> : <Instances />
      break
    case "containers":
      page = <Containers />
      break
    case "tunnels":
      page = <Tunnels />
      break
    case "cluster":
      page = <Cluster />
      break
    case "vault":
      page = <Vault />
      break
    case "audit":
      page = <Audit />
      break
    case "nodes":
      page = <Nodes />
      break
    case "accounts":
      page = uuid ? <Login /> : <Accounts />
      break
    case "settings":
      page = <Settings />
      break
    default:
      page = (
        <div className="empty" style={{ padding: "15vh 0" }}>
          <div className="empty-title" style={{ fontSize: 28, color: "var(--ink)", letterSpacing: "0.2em" }}>
            404
          </div>
          <div>页面不存在：/{parts.join("/")}</div>
        </div>
      )
  }

  return <Layout>{page}</Layout>
}

export default function App() {
  return (
    <RouterProvider>
      <Shell />
      <Toaster position="bottom-right" richColors closeButton />
    </RouterProvider>
  )
}
