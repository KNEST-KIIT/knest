'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/cn'
import { drawCard, loadCardFonts, readPalette, type CardData, type Palette } from '@/lib/builder-card/draw'
import {
  CARD_HEIGHT_MM,
  CARD_HEIGHT_PX,
  CARD_WIDTH_MM,
  CARD_WIDTH_PX,
  cardFileName,
} from '@/lib/builder-card/layout'

type Side = 'front' | 'back'
const MAX_PHOTO_UPLOAD_BYTES = 8 * 1024 * 1024
const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/**
 * The Builder Card: a designed, printable card for a member. One drawing routine produces the preview, the PNG
 * downloads and the print sheet, so what is on screen is exactly what is saved or printed. Size is 85.6 x 54 mm
 * (the standard ID card) at 300 dpi.
 */
export function BuilderCard({
  data,
  photoVersion,
  onPhotoVersion,
}: {
  data: CardData
  /** Changes whenever the stored photo changes; null means there is no photo. */
  photoVersion: number | null
  onPhotoVersion: (version: number | null) => void
}) {
  const [side, setSide] = useState<Side>('front')
  const [loaded, setLoaded] = useState<{ version: number; image: HTMLImageElement } | null>(null)
  const [palette, setPalette] = useState<Palette | null>(null)
  const [busy, setBusy] = useState<'upload' | 'remove' | 'download' | 'print' | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const noticeId = useId()

  // Colours and fonts come from the live theme, once the fonts are ready.
  useEffect(() => {
    let cancelled = false
    const next = readPalette()
    loadCardFonts(next).then(() => {
      if (!cancelled) setPalette(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Load the stored photo whenever it changes. A photo loaded for an older version is never drawn.
  useEffect(() => {
    if (photoVersion === null) return
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (!cancelled) setLoaded({ version: photoVersion, image })
    }
    image.src = `/api/profile/photo?v=${photoVersion}`
    return () => {
      cancelled = true
    }
  }, [photoVersion])
  const photo = photoVersion !== null && loaded?.version === photoVersion ? loaded.image : null

  // Redraw the visible side.
  useEffect(() => {
    if (!palette || !canvasRef.current) return
    drawCard(canvasRef.current, side, data, photo, palette)
  }, [data, photo, palette, side])

  const render = useCallback(
    (which: Side): HTMLCanvasElement | null => {
      if (!palette) return null
      const canvas = document.createElement('canvas')
      drawCard(canvas, which, data, photo, palette)
      return canvas
    },
    [data, photo, palette],
  )

  async function uploadPhoto(file: File) {
    if (busy) return
    if (!ACCEPTED_PHOTO_TYPES.has(file.type)) {
      setNotice({ kind: 'error', text: 'Choose a JPEG, PNG or WebP image.' })
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    if (file.size > MAX_PHOTO_UPLOAD_BYTES) {
      setNotice({ kind: 'error', text: 'That photo is over 8 MB. Try a smaller one.' })
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    setBusy('upload')
    setNotice(null)
    try {
      const body = new FormData()
      body.append('photo', file)
      const res = await fetch('/api/profile/photo', { method: 'POST', body })
      const json = (await res.json().catch(() => ({}))) as { version?: number; error?: string }
      if (!res.ok) {
        setNotice({ kind: 'error', text: json.error ?? 'Could not upload that photo. Try again.' })
        return
      }
      onPhotoVersion(json.version ?? Date.now())
      setSide('front')
      setNotice({ kind: 'ok', text: 'Photo added to your card.' })
    } catch {
      setNotice({ kind: 'error', text: 'Connection error. Check your network and try again.' })
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function removePhoto() {
    if (busy) return
    setBusy('remove')
    setNotice(null)
    try {
      const res = await fetch('/api/profile/photo', { method: 'DELETE' })
      if (!res.ok) {
        setNotice({ kind: 'error', text: 'Could not remove the photo. Try again.' })
        return
      }
      onPhotoVersion(null)
      setNotice({ kind: 'ok', text: 'Photo removed.' })
    } catch {
      setNotice({ kind: 'error', text: 'Connection error. Check your network and try again.' })
    } finally {
      setBusy(null)
    }
  }

  function toBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  }

  async function download(which: Side) {
    if (busy) return
    const canvas = render(which)
    if (!canvas) return
    setBusy('download')
    setNotice(null)
    const blob = await toBlob(canvas)
    setBusy(null)
    if (!blob) {
      setNotice({ kind: 'error', text: 'Could not create the image. Try again.' })
      return
    }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = cardFileName(data.name || 'member', which)
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice({ kind: 'ok', text: `Saved the ${which} of your card (${CARD_WIDTH_PX} x ${CARD_HEIGHT_PX} px, print ready).` })
  }

  /** Prints the front and back at true size, on a page with nothing else on it. */
  async function print() {
    if (busy) return
    const front = render('front')
    const back = render('back')
    if (!front || !back) return
    setBusy('print')
    setNotice(null)
    const [frontUrl, backUrl] = await Promise.all([toBlob(front), toBlob(back)]).then((blobs) =>
      blobs.map((blob) => (blob ? URL.createObjectURL(blob) : '')),
    )
    if (!frontUrl || !backUrl) {
      setBusy(null)
      setNotice({ kind: 'error', text: 'Could not prepare the print page. Try again.' })
      return
    }

    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.position = 'fixed'
    frame.style.inset = '0 auto auto 0'
    frame.style.width = '0'
    frame.style.height = '0'
    frame.style.border = '0'
    document.body.appendChild(frame)

    const doc = frame.contentDocument
    const win = frame.contentWindow
    if (!doc || !win) {
      frame.remove()
      setBusy(null)
      setNotice({ kind: 'error', text: 'Printing is not available in this browser. Download the images instead.' })
      return
    }
    doc.title = 'KNEST Builder Card'
    doc.body.style.margin = '0'
    doc.body.style.background = 'white'
    const sheet = doc.createElement('div')
    sheet.style.display = 'flex'
    sheet.style.flexDirection = 'column'
    sheet.style.alignItems = 'center'
    sheet.style.gap = '8mm'
    sheet.style.padding = '10mm'
    for (const [url, label] of [
      [frontUrl, 'Front of your Builder Card'],
      [backUrl, 'Back of your Builder Card'],
    ] as const) {
      const img = doc.createElement('img')
      img.src = url
      img.alt = label
      img.style.width = `${CARD_WIDTH_MM}mm`
      img.style.height = `${CARD_HEIGHT_MM}mm`
      img.style.display = 'block'
      img.style.outline = '0.2mm dashed gray'
      img.style.outlineOffset = '1mm'
      sheet.appendChild(img)
    }
    doc.body.appendChild(sheet)
    // Colours are printed as drawn; without this a browser may drop the dark background of the front.
    const style = doc.createElement('style')
    doc.head.appendChild(style)
    style.sheet?.insertRule('@page { margin: 0 }', 0)
    style.sheet?.insertRule('html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }', 1)

    await Promise.all(
      Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise((resolve) => (img.onload = img.onerror = resolve)))),
    )
    const cleanup = () => {
      frame.remove()
      URL.revokeObjectURL(frontUrl)
      URL.revokeObjectURL(backUrl)
    }
    win.addEventListener('afterprint', cleanup, { once: true })
    // Some browsers never fire afterprint for a hidden frame: clean up eventually either way.
    setTimeout(cleanup, 5 * 60 * 1000)
    setBusy(null)
    win.focus()
    win.print()
  }

  const summary = [
    data.name.trim() || 'Your name',
    data.role,
    data.stage,
    data.school.trim() || 'KIIT University',
    data.graduationYear ? `Class of ${data.graduationYear}` : null,
  ]
    .filter(Boolean)
    .join(', ')
  const ready = palette !== null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="whitespace-nowrap text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-signal)]">
          Builder Card
        </span>
        <div role="group" aria-label="Card side" className="inline-flex rounded-full border border-[var(--color-line-strong)] p-0.5">
          {(['front', 'back'] as const).map((which) => (
            <button
              key={which}
              type="button"
              aria-pressed={side === which}
              onClick={() => setSide(which)}
              className={cn(
                'min-h-[var(--control-height-lg)] rounded-full px-3 text-sm font-medium capitalize transition-colors duration-200 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)]',
                side === which
                  ? 'bg-[var(--color-ink)] text-[var(--color-paper)]'
                  : 'text-[var(--color-ink-soft)] hover:bg-black/5',
              )}
            >
              {which}
            </button>
          ))}
        </div>
      </div>

      <figure className="m-0">
        <div
          className="overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-paper-soft)] shadow-[var(--shadow-floating)]"
          style={{ aspectRatio: `${CARD_WIDTH_PX} / ${CARD_HEIGHT_PX}` }}
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`${side === 'front' ? 'Front' : 'Back'} of your Builder Card. ${summary}.`}
            className={cn('block size-full transition-opacity duration-200 motion-reduce:transition-none', !ready && 'opacity-0')}
            width={CARD_WIDTH_PX}
            height={CARD_HEIGHT_PX}
          />
        </div>
        <figcaption className="mt-2 text-xs text-[var(--color-ink-muted)]">
          Updates as you type. Size {CARD_WIDTH_MM} x {CARD_HEIGHT_MM} mm, the standard ID card, at 300 dpi.
        </figcaption>
      </figure>

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a profile photo"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void uploadPhoto(file)
          }}
        />
        <Button type="button" size="sm" variant="secondary" loading={busy === 'upload'} onClick={() => !busy && fileRef.current?.click()}>
          {busy === 'upload' ? 'Uploading…' : photoVersion === null ? 'Add your photo' : 'Change photo'}
        </Button>
        {photoVersion !== null && (
          <Button type="button" size="sm" variant="ghost" loading={busy === 'remove'} onClick={() => void removePhoto()}>
            Remove photo
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-[var(--color-line)] pt-4">
        <Button type="button" size="sm" disabled={!ready} loading={busy === 'download'} onClick={() => void download('front')}>
          Download front
        </Button>
        <Button type="button" size="sm" disabled={!ready} loading={busy === 'download'} onClick={() => void download('back')}>
          Download back
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={!ready} loading={busy === 'print'} onClick={() => void print()}>
          Print card
        </Button>
      </div>

      <p id={noticeId} role={notice?.kind === 'error' ? 'alert' : 'status'} className={cn('min-h-[1.25rem] text-xs font-medium', notice?.kind === 'error' ? 'text-[var(--color-critical)]' : 'text-[var(--color-positive)]')}>
        {notice?.text ?? ''}
      </p>
      <p className="text-xs text-[var(--color-ink-muted)]">
        To print: choose actual size or 100% scale, and any card stock. The dashed line is the cut guide. Your photo stays private to you; it only appears on the card you download or print.
      </p>
    </div>
  )
}
