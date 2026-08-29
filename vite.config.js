import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 开发代理：把面板与节点 API 同源化，规避浏览器 CORS 限制。
// 目标节点可用环境变量 IRIX_NODE_URL 覆盖（默认 http://127.0.0.1:12346）。
// 用法：连接页「节点地址」填 /node-api（或由自动探测填入），面板请求即经此代理转发。
// 注意：前缀不能以 /node 开头 —— /node_modules 是 Vite 的依赖服务路径，会被误劫持。
const nodeTarget = process.env.IRIX_NODE_URL || 'http://127.0.0.1:12346'

// 生产构建时注入安全策略（dev 不注入：CSP 会拦 vite 的 inline HMR 脚本）
// - CSP：面板无第三方资源；connect-src 放开 http(s)/ws(s) 是因为节点地址可自由配置（直连模式）
// - Referrer-Policy no-referrer：防止任何 URL（含票据/WS 握手）经 Referer 外泄
const securityHeadersPlugin = {
  name: 'inject-security-policies',
  apply: 'build',
  transformIndexHtml(html) {
    const policies = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "connect-src 'self' http: https: ws: wss:",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
    return html.replace(
      '<meta name="color-scheme" content="dark" />',
      `<meta http-equiv="Content-Security-Policy" content="${policies}" />\n    <meta name="Referrer-Policy" content="no-referrer" />\n    <meta name="color-scheme" content="dark" />`,
    )
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), securityHeadersPlugin],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    // 忽略本地测试产物与原子写临时目录：Windows 下 watcher 碰到锁文件/临时目录会 EBUSY 崩溃
    watch: {
      ignored: [
        "**/.chrome-profile/**",
        "**/dev-node-data/**",
        "**/dev-test-cwd/**",
        "**/*.tmpdir/**",
      ],
    },
    proxy: {
      '/node-api': {
        target: nodeTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/node-api/, ''),
        ws: true,
      },
    },
  },
  preview: {
    proxy: {
      '/node-api': {
        target: nodeTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/node-api/, ''),
        ws: true,
      },
    },
  },
})
