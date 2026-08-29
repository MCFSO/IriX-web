// ANSI SGR 序列 → 内联样式（控制台着色用）
// 支持常用 16 色前景/背景、加粗、下划线、反显、复位；其余序列剥离。

const FG = ["#c0c7d1", "#ff7b72", "#7bd88f", "#ffc46b", "#7cc7ff", "#d2a8ff", "#6fe3de", "#e8ecf2"]
const FG_BRIGHT = ["#8a97a8", "#ffa198", "#9be8b4", "#ffd08a", "#a5d6ff", "#dbb8ff", "#a5e8e1", "#ffffff"]
const BG = ["#1a222e", "#ff7b72", "#7bd88f", "#ffc46b", "#7cc7ff", "#d2a8ff", "#6fe3de", "#e8ecf2"]
const BG_BRIGHT = ["#2e3a4d", "#ffa198", "#9be8b4", "#ffd08a", "#a5d6ff", "#dbb8ff", "#a5e8e1", "#ffffff"]

function styleToCss(style) {
  const out = []
  if (style.bold) out.push("font-weight:700")
  if (style.dim) out.push("opacity:0.6")
  if (style.underline) out.push("text-decoration:underline")
  if (style.fg != null) out.push(`color:${style.fg}`)
  if (style.bg != null) out.push(`background:${style.bg}`)
  return out.join(";")
}

/**
 * 把含 ANSI 转义的一行渲染成 React 节点数组。
 */
export function ansiLine(line, keyBase = 0) {
  const nodes = []
  let style = {}
  let buf = ""
  let i = 0
  const flush = () => {
    if (buf) {
      const css = styleToCss(style)
      nodes.push(css ? <span key={keyBase + i++} style={{ cssText: css }}>{buf}</span> : <span key={keyBase + i++}>{buf}</span>)
      buf = ""
    }
  }
  const s = String(line)
  for (let p = 0; p < s.length; p++) {
    const ch = s[p]
    if (ch === "\x1b" && s[p + 1] === "[") {
      const end = s.indexOf("m", p)
      if (end === -1) break
      flush()
      const seq = s.slice(p + 2, end)
      p = end
      if (seq === "0") {
        style = {}
        continue
      }
      for (const part of seq.split(";")) {
        const n = parseInt(part, 10)
        if (isNaN(n)) continue
        if (n === 1) style.bold = true
        else if (n === 22) {
          style.bold = false
          style.dim = false
        } else if (n === 2) style.dim = true
        else if (n === 4) style.underline = true
        else if (n === 24) style.underline = false
        else if (n === 7) {
          const t = style.fg
          style.fg = style.bg
          style.bg = t
        } else if (n >= 30 && n <= 37) style.fg = FG[n - 30]
        else if (n >= 90 && n <= 97) style.fg = FG_BRIGHT[n - 90]
        else if (n >= 40 && n <= 47) style.bg = BG[n - 40]
        else if (n >= 100 && n <= 107) style.bg = BG_BRIGHT[n - 100]
        else if (n === 39) style.fg = null
        else if (n === 49) style.bg = null
        // 其余（256 色等）忽略
      }
      continue
    }
    if (ch === "\x1b") {
      // 其他转义序列：跳过到下一个可打印字符
      p++
      continue
    }
    buf += ch
  }
  flush()
  return nodes.length ? nodes : [String(line)]
}

/** 剥离 ANSI 的纯文本（复制/搜索用） */
const ESC = String.fromCharCode(27)
const ANSI_RE = new RegExp(ESC + "\\[[0-9;?]*[ -/]*[@-~]", "g")
const ESC_RE = new RegExp(ESC, "g")
export function stripAnsi(s) {
  return String(s).replace(ANSI_RE, "").replace(ESC_RE, "")
}
