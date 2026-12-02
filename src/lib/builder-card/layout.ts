/**
 * Pure helpers for the Builder Card: text fitting, initials, link hosts and file names.
 * Kept free of the canvas so they can be tested without a browser.
 */

export type Measure = (text: string) => number

/** Card size in pixels at 300 dpi: 85.6 x 54 mm, the standard ID and business card. */
export const CARD_WIDTH_PX = 1012
export const CARD_HEIGHT_PX = 638
export const CARD_WIDTH_MM = 85.6
export const CARD_HEIGHT_MM = 54

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'KB'
  const first = parts[0]![0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : ''
  return (first + last).toUpperCase()
}

/** Splits on spaces into at most `maxLines` lines no wider than `maxWidth`; the last line ends with an ellipsis if text is cut. */
export function wrapLines(measure: Measure, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (measure(candidate) <= maxWidth || !current) {
      current = candidate
      continue
    }
    lines.push(current)
    if (lines.length === maxLines) {
      return ellipsise(measure, lines, maxWidth)
    }
    current = word
  }
  lines.push(current)
  if (lines.length > maxLines) return ellipsise(measure, lines.slice(0, maxLines), maxWidth)
  return lines.map((line) => clip(measure, line, maxWidth))
}

/** Shortens one line with an ellipsis until it fits, for a single word wider than the line. */
export function clip(measure: Measure, line: string, maxWidth: number): string {
  if (measure(line) <= maxWidth) return line
  let end = line.length
  while (end > 1 && measure(`${line.slice(0, end)}…`) > maxWidth) end--
  return `${line.slice(0, end).trimEnd()}…`
}

function ellipsise(measure: Measure, lines: string[], maxWidth: number): string[] {
  const out = lines.slice()
  const last = out[out.length - 1] ?? ''
  out[out.length - 1] = clip(measure, last.endsWith('…') ? last : `${last}…`, maxWidth)
  return out.map((line, index) => (index === out.length - 1 ? line : clip(measure, line, maxWidth)))
}

/** The largest font size from `max` down to `min` (steps of 2) at which `text` fits on `maxLines` lines. */
export function fitFontSize(measureAt: (size: number) => Measure, text: string, maxWidth: number, maxLines: number, max: number, min: number): number {
  for (let size = max; size > min; size -= 2) {
    const measure = measureAt(size)
    const lines = wrapLines(measure, text, maxWidth, maxLines + 1)
    if (lines.length <= maxLines && !lines.some((line) => line.endsWith('…'))) return size
  }
  return min
}

/** `https://www.linkedin.com/in/a-b/` becomes `linkedin.com/in/a-b`. Anything that is not a web address gives null. */
export function displayLink(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    const path = parsed.pathname.replace(/\/+$/, '')
    return `${parsed.hostname.replace(/^www\./, '')}${path === '/' ? '' : path}`
  } catch {
    return null
  }
}

export function cardFileName(name: string, side: 'front' | 'back'): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `knest-builder-card-${slug || 'member'}-${side}.png`
}

export function classOf(graduationYear: number | null): string | null {
  return graduationYear ? `Class of ${graduationYear}` : null
}

const escapeVCard = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')

/**
 * What the card's QR code holds: a contact card (vCard 3.0) that a phone camera offers to save. It carries only
 * what the member typed on the card itself: no e-mail address, phone number or account id. Kept short so the
 * code stays large and easy to scan when printed small.
 */
export function contactCard(input: {
  name: string
  role: string
  school: string
  skills: string[]
  linkedinUrl: string
  websiteUrl: string
}): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVCard(input.name.trim() || 'KNEST Builder')}`]
  if (input.school.trim()) lines.push(`ORG:${escapeVCard(input.school.trim())}`)
  lines.push(`TITLE:${escapeVCard(`${input.role} at KNEST`)}`)
  for (const url of [input.linkedinUrl, input.websiteUrl]) {
    if (displayLink(url)) lines.push(`URL:${url.trim()}`)
  }
  lines.push('URL:https://kiitnest.com')
  const withNotes = [...lines, `NOTE:${escapeVCard(input.skills.slice(0, 5).join(', '))}`, 'END:VCARD']
  const plain = [...lines, 'END:VCARD']
  const text = input.skills.length > 0 ? withNotes.join('\n') : plain.join('\n')
  return text.length <= 380 ? text : plain.join('\n')
}
