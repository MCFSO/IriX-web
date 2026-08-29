import { useCallback, useEffect, useRef, useState } from "react"
import { getConn, getAccountToken, getMe, subscribeConn } from "./api"

/** 订阅连接配置（变化时重渲染） */
export function useConn() {
  const [conn, set] = useState(getConn)
  useEffect(() => subscribeConn(set), [])
  return conn
}

/** 轮询：每次 interval ms 执行 fn；返回 { data, error, loading, refresh } */
export function usePoll(fn, interval, deps = []) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const refresh = useCallback(async (silent = false) => {
    try {
      const out = await fnRef.current()
      setData(out)
      setError(null)
      return out
    } catch (err) {
      if (!silent) setError(err)
      throw err
    }
  }, [])

  useEffect(() => {
    let alive = true
    let timer = null
    const tick = async () => {
      try {
        const out = await fnRef.current()
        if (alive) {
          setData(out)
          setError(null)
        }
      } catch (err) {
        if (alive) setError(err)
      }
      if (alive && interval > 0) timer = setTimeout(tick, interval)
    }
    tick()
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interval, ...deps])

  return { data, error, refresh, setData }
}

/** 简单的异步加载：useAsync(fn, deps) → { data, error, loading, reload } */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const fnRef = useRef(fn)
  fnRef.current = fn

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await fnRef.current()
      setState({ data, error: null, loading: false })
      return data
    } catch (error) {
      setState({ data: null, error, loading: false })
      throw error
    }
  }, [])

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true }))
    fnRef
      .current()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { ...state, reload }
}

/**
 * 当前账户登录态：返回 { me, loading, hasToken, reload, logout }。
 * 仅当存在 account token 时拉取 /api/accounts/me；token 缺失则 me=null。
 * 切换节点（连接变化）会重新评估 token 并重拉。
 */
export function useAccount() {
  const [me, setMe] = useState(null)
  const [loading, setLoading] = useState(false)

  const reload = useCallback(async () => {
    if (!getAccountToken()) {
      setMe(null)
      setLoading(false)
      return null
    }
    setLoading(true)
    try {
      const out = await getMe()
      setMe(out)
      return out
    } catch {
      // token 无效/过期：清空身份（不清 token，避免误删他人会话；登出按钮显式清）
      setMe(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
    // 切换节点时重新评估（连接变化 → 节点隔离的 token 也变了）
    return subscribeConn(() => reload())
  }, [reload])

  return { me, loading, hasToken: !!getAccountToken(), reload }
}
