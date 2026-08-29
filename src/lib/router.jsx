import { createContext, useCallback, useContext, useEffect, useState } from "react"

// 极简 hash 路由：#/instances/{uuid}?query
// 提供 useRoute() → { path, parts, query, navigate }
// 提供 <Link to> 组件

const RouterCtx = createContext(null)

function parse() {
  const raw = location.hash.replace(/^#/, "") || "/"
  const [pathPart, queryPart] = raw.split("?")
  const path = pathPart || "/"
  const query = new URLSearchParams(queryPart || "")
  return { path, parts: path.split("/").filter(Boolean), query }
}

export function RouterProvider({ children }) {
  const [route, setRoute] = useState(parse)

  useEffect(() => {
    const onChange = () => setRoute(parse())
    window.addEventListener("hashchange", onChange)
    return () => window.removeEventListener("hashchange", onChange)
  }, [])

  const navigate = useCallback((to) => {
    if (to === location.hash.replace(/^#/, "")) return
    location.hash = to.startsWith("#") ? to.slice(1) : to
  }, [])

  return <RouterCtx.Provider value={{ ...route, navigate }}>{children}</RouterCtx.Provider>
}

export function useRoute() {
  return useContext(RouterCtx)
}

export function Link({ to, children, className, title, ...rest }) {
  const { navigate } = useRoute()
  return (
    <a
      href={`#${to}`}
      title={title}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        navigate(to)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}

/** 从当前路由解析实例 uuid：/instances/{uuid} */
export function useRouteUUID() {
  const { parts } = useRoute()
  if (parts[0] === "instances" && parts[1]) return parts[1]
  if (parts[0] === "instances") return null
  return null
}
