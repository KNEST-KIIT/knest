/**
 * Markdown-lite for community posts: bold, italic, inline code, code blocks and links. Nothing else.
 *
 * This produces a small tree that React renders as elements. It never produces HTML, so there is no string a
 * script could ride in on. Links must be http or https; anything else (javascript:, data:, a relative path) is
 * shown as plain text.
 */

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; label: string }

export type Block = { type: 'paragraph'; children: Inline[] } | { type: 'code'; value: string }

/** Returns a normalised address if it is a plain web link, otherwise null. */
export function safeHref(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password) return null
  return url.toString()
}

// One alternative per construct, tried left to right at each position.
const INLINE = /`([^`\n]+)`|\[([^\]\n]{1,200})\]\(\s*([^\s)]+)\s*\)|(https?:\/\/[^\s<>()[\]]+)|\*\*([^*\n]+)\*\*|(?<![*\w])\*([^*\n]+)\*(?![*\w])/g

export function parseInline(line: string): Inline[] {
  const out: Inline[] = []
  let last = 0
  const push = (value: string) => {
    if (value) out.push({ type: 'text', value })
  }
  for (const m of line.matchAll(INLINE)) {
    const index = m.index ?? 0
    push(line.slice(last, index))
    last = index + m[0].length
    if (m[1] !== undefined) {
      out.push({ type: 'code', value: m[1] })
    } else if (m[2] !== undefined && m[3] !== undefined) {
      const href = safeHref(m[3])
      if (href) out.push({ type: 'link', href, label: m[2] })
      else push(m[0])
    } else if (m[4] !== undefined) {
      const trimmed = m[4].replace(/[.,;:!?]+$/, '')
      const href = safeHref(trimmed)
      if (href) {
        out.push({ type: 'link', href, label: trimmed })
        push(m[4].slice(trimmed.length))
      } else push(m[4])
    } else if (m[5] !== undefined) {
      out.push({ type: 'bold', value: m[5] })
    } else if (m[6] !== undefined) {
      out.push({ type: 'italic', value: m[6] })
    }
  }
  push(line.slice(last))
  return out
}

/**
 * Blocks are separated by blank lines. A line break inside a paragraph is kept (as a newline in a text node, which
 * the renderer shows with `white-space: pre-wrap`). A fenced block starts and ends with a line of three backticks.
 */
export function parseMarkdownLite(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('\n')) })
    paragraph = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (line.trim().startsWith('```')) {
      flush()
      const code: string[] = []
      i++
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        code.push(lines[i] ?? '')
        i++
      }
      blocks.push({ type: 'code', value: code.join('\n') })
    } else if (line.trim() === '') {
      flush()
    } else {
      paragraph.push(line)
    }
  }
  flush()
  return blocks
}
