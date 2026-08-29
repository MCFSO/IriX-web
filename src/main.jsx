import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initSessionTokens } from './lib/api'

// 先把 localStorage 中的密文会话令牌解密进内存缓存，再渲染，
// 避免首个请求发出时令牌缓存尚未就绪（明文不会出现在 localStorage 中）。
initSessionTokens().finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
