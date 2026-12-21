import { NextResponse } from 'next/server';
import { IrixError, errorMessage, irixFetch } from '@/lib/irix/client';
import { endpoints, matchEndpoint, type EndpointDef } from '@/lib/irix/endpoints';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path?: string[] }> };

/**
 * 浏览器 → 本站 BFF → IriX-Node。
 * 好处：不需要后端开 CORS，会话令牌始终留在 httpOnly Cookie 里。
 * 安全：只放行 endpoints.ts 里登记过的「方法 + 路径」组合，避免变成任意转发器。
 */
async function handle(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const target = `/${(path ?? []).join('/')}`;
  const method = (request.method || 'GET').toUpperCase();

  const key = matchEndpoint(method, target);
  if (!key) {
    return NextResponse.json(
      { status: 403, data: `端点未在 lib/irix/endpoints.ts 登记：${method} ${target}`, time: Date.now() },
      { status: 403 },
    );
  }

  const def = endpoints[key] as EndpointDef;
  // 上游路径：只有「路径带结尾斜杠」这类特例需要改写
  const upstream = target === def.path ? (def.upstream ?? def.path) : target;

  const query: Record<string, string> = {};
  new URL(request.url).searchParams.forEach((value, urlKey) => {
    query[urlKey] = value;
  });

  const contentType = request.headers.get('content-type') ?? '';
  let jsonBody: unknown;
  let rawBody: { data: BodyInit | null; contentType: string } | undefined;

  if (method !== 'GET' && method !== 'HEAD') {
    if (contentType.includes('multipart/form-data')) {
      rawBody = { data: request.body, contentType };
    } else {
      const text = await request.text();
      if (text) {
        try {
          jsonBody = JSON.parse(text);
        } catch {
          return NextResponse.json(
            { status: 400, data: '请求体不是合法 JSON', time: Date.now() },
            { status: 400 },
          );
        }
      }
    }
  }

  try {
    const data = await irixFetch<unknown>(upstream, {
      method: method as 'GET' | 'POST' | 'PUT' | 'DELETE',
      query,
      body: jsonBody,
      rawBody,
    });
    return NextResponse.json({ status: 200, data, time: Date.now() });
  } catch (error) {
    const status = error instanceof IrixError ? error.status : 502;
    return NextResponse.json(
      { status, data: errorMessage(error), time: Date.now() },
      { status },
    );
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
