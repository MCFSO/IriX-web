/**
 * IriX Console 后端连接配置。
 *
 * 换后端只需要改这个文件（或使用同名环境变量覆盖）：
 *   apiBaseUrl  →  IRIX_API_BASE_URL
 *   timeoutMs   →  IRIX_TIMEOUT_MS
 *
 * 鉴权一律使用账号登录：登录成功后令牌写入 httpOnly Cookie，
 * 由服务端在请求 IriX-Node 时注入 Authorization: Bearer <token>。
 * 部署到 Cloudflare Workers 时不要在这里写敏感信息。
 */
export type IrixConfig = {
  /** IriX-Node 地址，例如 https://irix.example.com 或 http://192.168.1.10:23333 */
  apiBaseUrl: string;
  /** 请求超时（毫秒） */
  timeoutMs?: number;
};

const config: IrixConfig = {
  apiBaseUrl: '',
  timeoutMs: 10000,
};

export default config;
