import { useCallback, useEffect, useState } from "react"
import { ErrorCard, PageHead, Spinner, Tabs } from "../components/ui"
import { Card, CardContent } from "@/components/ui/card"
import { get } from "../lib/api"
import DockerTab from "./containers/DockerTab"
import BastilleTab from "./containers/BastilleTab"

export default function Containers() {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState("docker")

  const load = useCallback(async () => {
    try {
      const out = await get("/api/container/info")
      setInfo(out ?? {})
      setError(null)
    } catch (err) {
      setError(err)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const runtime = info?.runtime || ""
  const available = info?.available === true

  return (
    <div>
      <PageHead
        eyebrow="CONTAINERS"
        title="容器"
        desc={info ? `运行时 ${runtime || "未检测到"} · ${info.platform}${info.version ? ` · v${info.version}` : ""}` : "检测中…"}
      />

      {error && <ErrorCard error={error} retry={load} />}

      {!info ? (
        <div className="empty" style={{ padding: "12vh 0" }}>
          <Spinner /> 检测容器运行时…
        </div>
      ) : !available ? (
        <Card>
          <CardContent style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <span className="dot stopx" style={{ marginTop: 4 }} />
            <div style={{ lineHeight: 1.8 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>当前节点不支持容器能力</div>
              <div style={{ color: "var(--muted)", fontSize: 12.5 }}>{info.error || "未检测到可用的容器运行时"}</div>
              <div style={{ color: "var(--dim)", fontSize: 11.5, marginTop: 6 }}>
                Linux 节点需要安装 docker CLI；FreeBSD 节点需要安装 bastille。
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <Tabs
            tabs={[
              { id: "docker", label: "Docker" },
              { id: "bastille", label: "Bastille (FreeBSD)" },
            ]}
            active={tab}
            onChange={setTab}
          />
          <div style={{ marginTop: 14 }}>
            {tab === "docker" ? <DockerTab /> : <BastilleTab />}
          </div>
        </>
      )}
    </div>
  )
}
