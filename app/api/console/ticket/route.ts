import { NextResponse } from 'next/server';
import { detectModeKind } from '@/lib/irix/client';
import { getIrixConfig } from '@/lib/irix/config';
import { readSessionToken } from '@/lib/irix/session';

export const dynamic = 'force-dynamic';

/**
 * 实时控制台的 WS 票据。
 *
 * 浏览器建立 WebSocket 时无法自定义 Authorization 头，IriX-Node 只对
 * `GET /api/instance/console/ws` 允许 `?token=` 承载会话令牌（见后端
 * queryTokenAllowed），所以这里在服务端取 Cookie 后拼出直连地址交给浏览器。
 *
 * 这意味着令牌会短暂暴露给页面 JS；不需要实时控制台时设 `IRIX_CONSOLE_WS=0`
 * 即可关闭该通道，前端自动回退到 outputlog 轮询。
 */
export async function GET(request: Request) {
  const config = getIrixConfig();
  const url = new URL(request.url);
  const uuid = url.searchParams.get('uuid')?.trim();
  const daemonId = url.searchParams.get('daemonId')?.trim() || undefined;

  if (!config.isConfigured) {
    return NextResponse.json({ status: 428, data: '尚未配置后端地址', time: Date.now() }, { status: 428 });
  }
  if (!config.wsEnabled) {
    return NextResponse.json(
      { status: 403, data: '实时控制台已关闭（IRIX_CONSOLE_WS=0），将使用轮询', time: Date.now() },
      { status: 403 },
    );
  }
  if (!uuid) {
    return NextResponse.json({ status: 400, data: '缺少 uuid', time: Date.now() }, { status: 400 });
  }

  const token = await readSessionToken();
  if (!token) {
    return NextResponse.json({ status: 401, data: '未登录', time: Date.now() }, { status: 401 });
  }

  // Web 控制台只连管理后端（backend）：浏览器直连后端代理的 WebSocket（后端再带凭据连节点）。
  // 节点域 WS 路径 `/api/instance/console/ws` 经 `/api/backend/proxy/{daemonId}/…` 转发；
  // 没有 daemonId 时用 `auto` 让后端自动分配目标节点。
  const kind = await detectModeKind();
  if (kind !== 'backend') {
    return NextResponse.json(
      { status: 421, data: 'Web 控制台只支持连接管理后端（-mode backend）', time: Date.now() },
      { status: 421 },
    );
  }
  const proxyTarget = daemonId || 'auto';
  const wsUrl = new URL(
    `${config.wsBaseUrl}/api/backend/proxy/${encodeURIComponent(proxyTarget)}/api/instance/console/ws`,
  );
  wsUrl.searchParams.set('uuid', uuid);
  if (daemonId) wsUrl.searchParams.set('daemonId', daemonId);
  wsUrl.searchParams.set('token', token);

  return NextResponse.json({
    status: 200,
    data: { wsUrl: wsUrl.toString(), host: config.wsBaseUrl },
    time: Date.now(),
  });
}
