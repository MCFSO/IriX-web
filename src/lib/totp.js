// TOTP（RFC 6238，HMAC-SHA1，6 位，30 秒）客户端实现
// 用于初始化时展示当前验证码；解锁时用户可从自己的认证器应用输入。

function base32Decode(s) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "")
  let bits = 0
  let value = 0
  const out = []
  for (const ch of clean) {
    value = (value << 5) | alphabet.indexOf(ch)
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

async function hmacSha1(keyBytes, msgBytes) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"])
  const sig = await crypto.subtle.sign("HMAC", key, msgBytes)
  return new Uint8Array(sig)
}

function counterBytes(counter) {
  const b = new ArrayBuffer(8)
  const v = new DataView(b)
  v.setUint32(0, Math.floor(counter / 2 ** 32))
  v.setUint32(4, counter >>> 0)
  return new Uint8Array(b)
}

/** 由 base32 secret 计算当前 6 位 TOTP */
export async function totpNow(secret, at = Date.now()) {
  try {
    const counter = Math.floor(at / 1000 / 30)
    const mac = await hmacSha1(base32Decode(secret), counterBytes(counter))
    const offset = mac[mac.length - 1] & 0x0f
    const code = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3]
    return String(code % 1e6).padStart(6, "0")
  } catch {
    return "------"
  }
}

/** 从 otpauth:// URI 提取 secret */
export function secretFromOtpauth(uri) {
  try {
    const u = new URL(uri)
    return u.searchParams.get("secret") ?? ""
  } catch {
    const m = uri.match(/secret=([^&]+)/)
    return m ? m[1] : ""
  }
}

/* ============ 证书签名（WebCrypto） ============ */

/** 解析 PEM，返回各类型块 */
export function parsePem(text) {
  const out = {}
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g
  let m
  while ((m = re.exec(text))) {
    out[m[1]] = m[2].replace(/\s+/g, "")
  }
  return out
}

function b64ToBytes(b64) {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "")
  const pad = clean.length % 4
  const padded = pad ? clean + "=".repeat(4 - pad) : clean
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToB64Url(bytes) {
  let bin = ""
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")
}

function pemBlockToDer(pem) {
  // PEM → DER：把 base64 转成 ArrayBuffer
  const bytes = b64ToBytes(pem)
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

/** 从 PEM 私钥导入 CryptoKey（支持 PKCS#8 "PRIVATE KEY" 与 "RSA PRIVATE KEY"） */
export async function importPrivateKey(pemText) {
  const blocks = parsePem(pemText)
  if (blocks["PRIVATE KEY"]) {
    return crypto.subtle.importKey("pkcs8", pemBlockToDer(blocks["PRIVATE KEY"]), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"])
  }
  if (blocks["RSA PRIVATE KEY"]) {
    return crypto.subtle.importKey("pkcs8", pemBlockToDer(blocks["RSA PRIVATE KEY"]), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"])
  }
  throw new Error("未找到可用的 RSA 私钥（支持 PKCS#8 与 PKCS#1 PEM，需未加密）")
}

/** 用私钥对消息签名（RSASSA-PKCS1-v1_5 + SHA-256），返回 base64（无填充） */
export async function signMessage(privateKey, message) {
  const enc = new TextEncoder()
  const sig = await crypto.subtle.sign({ name: "RSASSA-PKCS1-v1_5" }, privateKey, enc.encode(message))
  return bytesToB64Url(new Uint8Array(sig))
}
