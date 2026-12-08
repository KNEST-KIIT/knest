import { encodeQr } from '@/lib/lab-qr/client/qr'
import {
  CARD_HEIGHT_PX as H,
  CARD_WIDTH_PX as W,
  classOf,
  clip,
  contactCard,
  displayLink,
  fitFontSize,
  initialsOf,
  wrapLines,
} from './layout'

export type CardData = {
  name: string
  role: string
  stage: string | null
  school: string
  graduationYear: number | null
  bio: string
  skills: string[]
  linkedinUrl: string
  websiteUrl: string
}

export type Palette = {
  ink: string
  inkSoft: string
  inkMuted: string
  paper: string
  paperSoft: string
  paperRaised: string
  signal: string
  signalDeep: string
  line: string
  display: string
  text: string
}

const NAME_PLACEHOLDER = 'Your name here'

/** Reads colours and fonts from the live theme, so the card always matches the site and never carries its own palette. */
export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement)
  const get = (name: string) => css.getPropertyValue(name).trim()
  return {
    ink: get('--color-ink'),
    inkSoft: get('--color-ink-soft'),
    inkMuted: get('--color-ink-muted'),
    paper: get('--color-paper'),
    paperSoft: get('--color-paper-soft'),
    paperRaised: get('--color-paper-raised'),
    signal: get('--color-signal'),
    signalDeep: get('--color-signal-deep'),
    line: get('--color-line'),
    display: get('--font-display'),
    text: get('--font-text'),
  }
}

/** Makes sure the card fonts are loaded before anything is measured or drawn. */
export async function loadCardFonts(palette: Palette): Promise<void> {
  await Promise.all([
    document.fonts.load(`600 64px ${palette.display}`),
    document.fonts.load(`500 30px ${palette.display}`),
    document.fonts.load(`500 24px ${palette.text}`),
    document.fonts.load(`600 24px ${palette.text}`),
  ]).catch(() => undefined)
}

function font(weight: number, size: number, family: string): string {
  return `${weight} ${size}px ${family}`
}

function arch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = w / 2
  ctx.beginPath()
  ctx.moveTo(x, y + h)
  ctx.lineTo(x, y + r)
  ctx.arc(x + r, y + r, r, Math.PI, 0)
  ctx.lineTo(x + w, y + h)
  ctx.closePath()
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, h / 2)
}

function letterSpaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  ctx.letterSpacing = `${spacing}px`
  ctx.fillText(text, x, y)
  ctx.letterSpacing = '0px'
}

const widthOf = (ctx: CanvasRenderingContext2D) => (text: string) => ctx.measureText(text).width

/** The front: a dark card, the photo in an arch, the name large. */
function drawFront(ctx: CanvasRenderingContext2D, data: CardData, photo: CanvasImageSource | null, p: Palette) {
  ctx.fillStyle = p.ink
  ctx.fillRect(0, 0, W, H)

  // A soft glow behind the photo, and a fine arch outline echoing the photo shape.
  const glow = ctx.createRadialGradient(W - 230, H - 120, 20, W - 230, H - 120, 420)
  glow.addColorStop(0, p.signal)
  glow.addColorStop(1, p.ink)
  ctx.globalAlpha = 0.55
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1

  const ax = W - 372
  const ay = 64
  const aw = 296
  const ah = H - 128
  ctx.strokeStyle = p.paper
  ctx.globalAlpha = 0.22
  ctx.lineWidth = 2
  arch(ctx, ax - 22, ay - 22, aw + 44, ah + 44)
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.save()
  arch(ctx, ax, ay, aw, ah)
  ctx.clip()
  if (photo) {
    // The stored photo is square, so scale it until it covers the taller arch and centre it.
    ctx.drawImage(photo, ax + (aw - ah) / 2, ay, ah, ah)
  } else {
    ctx.fillStyle = p.paperSoft
    ctx.fillRect(ax, ay, aw, ah)
    ctx.fillStyle = p.signalDeep
    ctx.font = font(600, 128, p.display)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(initialsOf(data.name), ax + aw / 2, ay + ah / 2 + 16)
    ctx.textAlign = 'left'
  }
  ctx.restore()

  // Wordmark.
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = p.paper
  ctx.font = font(600, 30, p.display)
  letterSpaced(ctx, 'KNEST', 64, 92, 6)
  ctx.globalAlpha = 0.6
  ctx.font = font(600, 17, p.text)
  letterSpaced(ctx, 'BUILDER CARD', 66, 122, 4)
  ctx.globalAlpha = 1

  // Name: as large as fits on two lines in the space left of the photo.
  const textWidth = ax - 64 - 40
  const name = data.name.trim() || NAME_PLACEHOLDER
  const size = fitFontSize(
    (s) => {
      ctx.font = font(600, s, p.display)
      return widthOf(ctx)
    },
    name,
    textWidth,
    2,
    84,
    40,
  )
  ctx.font = font(600, size, p.display)
  const nameLines = wrapLines(widthOf(ctx), name, textWidth, 2)
  ctx.fillStyle = p.paper
  const baseline = 318 - (nameLines.length - 1) * size * 0.5
  nameLines.forEach((line, i) => ctx.fillText(line, 64, baseline + i * size * 1.04))

  // Role pill and stage.
  const pillY = baseline + (nameLines.length - 1) * size * 1.04 + 44
  ctx.font = font(600, 19, p.text)
  const roleText = data.role.toUpperCase()
  ctx.letterSpacing = '3px' // ds-allow-hardcode: canvas API takes a literal length
  const roleWidth = ctx.measureText(roleText).width + 44
  ctx.letterSpacing = '0px'
  ctx.fillStyle = p.signal
  pill(ctx, 64, pillY, roleWidth, 44)
  ctx.fill()
  ctx.fillStyle = p.paper
  letterSpaced(ctx, roleText, 64 + 22, pillY + 29, 3)
  if (data.stage) {
    ctx.fillStyle = p.paper
    ctx.globalAlpha = 0.75
    ctx.font = font(500, 22, p.text)
    ctx.fillText(clip(widthOf(ctx), data.stage, textWidth - roleWidth - 24), 64 + roleWidth + 20, pillY + 29)
    ctx.globalAlpha = 1
  }

  // Footer.
  const meta = [data.school.trim() || 'KIIT University', classOf(data.graduationYear)].filter(Boolean).join('  ·  ')
  ctx.font = font(500, 22, p.text)
  ctx.fillStyle = p.paper
  ctx.globalAlpha = 0.85
  ctx.fillText(clip(widthOf(ctx), meta, textWidth), 64, H - 64)
  ctx.globalAlpha = 1
}

/** The back: parchment, a short bio, skills as pills, where to find the person. */
function drawBack(ctx: CanvasRenderingContext2D, data: CardData, p: Palette) {
  ctx.fillStyle = p.paper
  ctx.fillRect(0, 0, W, H)

  // The QR code: a contact card a phone camera offers to save. Dark modules on a light panel with a quiet zone.
  const matrix = encodeQr(contactCard(data))
  const quiet = 3
  const cells = matrix.size + quiet * 2
  const panel = 216
  const px = Math.floor(panel / cells)
  const qrSize = px * cells
  const qx = W - 64 - qrSize
  const qy = 64
  ctx.fillStyle = p.paperRaised
  ctx.beginPath()
  ctx.roundRect(qx - 6, qy - 6, qrSize + 12, qrSize + 12, 16)
  ctx.fill()
  ctx.fillStyle = p.ink
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.dark(r, c)) ctx.fillRect(qx + (c + quiet) * px, qy + (r + quiet) * px, px, px)
    }
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = p.inkMuted
  ctx.font = font(600, 15, p.text)
  letterSpaced(ctx, 'SCAN TO SAVE CONTACT', qx + qrSize / 2, qy + qrSize + 34, 2)
  ctx.textAlign = 'left'

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = p.signal
  ctx.font = font(600, 17, p.text)
  letterSpaced(ctx, 'WHAT I AM BUILDING', 64, 92, 4)

  const bioWidth = W - 64 - 64 - 216 - 40
  ctx.font = font(500, 30, p.display)
  ctx.fillStyle = p.ink
  const bio = data.bio.trim() || 'Add a short bio on your profile: what you are building and what you want to learn.'
  const bioLines = wrapLines(widthOf(ctx), bio, bioWidth, 5)
  bioLines.forEach((line, i) => ctx.fillText(line, 64, 148 + i * 42))

  // Skills.
  let x = 64
  let y = 396
  const maxX = W - 64
  ctx.font = font(600, 19, p.text)
  const skills = data.skills.length > 0 ? data.skills : ['Add your skills']
  let shown = 0
  for (const skill of skills) {
    const label = clip(widthOf(ctx), skill, 300)
    const w = ctx.measureText(label).width + 36
    if (x + w > maxX) {
      x = 64
      y += 52
    }
    if (y > 450) break
    ctx.strokeStyle = p.ink
    ctx.lineWidth = 2
    pill(ctx, x, y, w, 40)
    ctx.stroke()
    ctx.fillStyle = p.ink
    ctx.fillText(label, x + 18, y + 27)
    x += w + 12
    shown++
  }
  if (shown < skills.length) {
    ctx.fillStyle = p.inkMuted
    ctx.fillText(`+${skills.length - shown}`, x + 4, y + 27)
  }

  // Footer: links on the left, the wordmark on the right.
  ctx.strokeStyle = p.line
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(64, H - 96)
  ctx.lineTo(W - 64, H - 96)
  ctx.stroke()
  const links = [displayLink(data.linkedinUrl), displayLink(data.websiteUrl)].filter((l): l is string => Boolean(l))
  ctx.font = font(500, 21, p.text)
  ctx.fillStyle = p.inkSoft
  ctx.fillText(clip(widthOf(ctx), links.join('   ·   ') || 'kiitnest.com', 600), 64, H - 52)
  ctx.textAlign = 'right'
  ctx.fillStyle = p.signal
  ctx.font = font(600, 24, p.display)
  letterSpaced(ctx, 'KNEST', W - 64, H - 52, 5)
  ctx.textAlign = 'left'
}

export function drawCard(
  canvas: HTMLCanvasElement,
  side: 'front' | 'back',
  data: CardData,
  photo: CanvasImageSource | null,
  palette: Palette,
): void {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)
  if (side === 'front') drawFront(ctx, data, photo, palette)
  else drawBack(ctx, data, palette)
}
