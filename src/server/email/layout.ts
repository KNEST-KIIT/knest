import { siteUrl } from '@/lib/site-url'
import { emailColor as c, emailDark as d, emailFont as f, emailSize as s } from './tokens'

/**
 * The one email layout. Every message is described as a spec and rendered twice from it: an HTML version for
 * mail clients and a plain-text version for clients that prefer text, screen readers that read text, and the
 * outbox's retry copy. Both carry the same words, so neither drifts.
 *
 * Built for mail clients, not browsers: table layout, inline styles, no web fonts, no images (the wordmark is
 * text, so it shows even when images are blocked), a 600px column that becomes full width on a phone, and a dark
 * palette only for clients that honour prefers-color-scheme. Every dynamic value is escaped, and a link is only
 * rendered when it is an http(s) address.
 */

export type EmailAction = { label: string; url: string }

export type EmailSpec = {
  subject: string
  /** The preview line shown after the subject in an inbox. About 90 characters; never repeats the subject. */
  preheader: string
  /** A small label above the heading that says what kind of message this is: "Account", "Lab", "Notice". */
  kicker: string
  heading: string
  /** Opening paragraphs. Line breaks inside a paragraph are kept. */
  paragraphs?: string[]
  /** Facts the reader acts on, as label and value rows (an application, a booking, a role). */
  details?: { label: string; value: string }[]
  /** Words someone else wrote (a notice, a lab message, an invitation note), set apart so it reads as theirs. */
  quote?: { attribution: string; text: string }
  /** The one thing to do. */
  action?: EmailAction & {
    /** Print the address under the button: for sign-in and reset links, where a reader may need to paste it. */
    showUrl?: boolean
  }
  /** Further links, as plain text links under the button. */
  links?: EmailAction[]
  /** Small print after the action: an expiry, or what to do if this was not you. */
  notes?: string[]
  /** Why the reader received this, shown in the footer. */
  reason: string
}

export type RenderedEmail = { subject: string; text: string; html: string }

const SITE_NAME = 'KNEST, KIIT University'

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** Only http(s) links are rendered; anything else (javascript:, data:, a bare path) is dropped rather than linked. */
export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

/** Paragraph text with its line breaks kept. */
function textBlock(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br>')
}

/** Shortens a preview to about 90 characters at a word boundary. */
export function preview(value: string, max = 90): string {
  const flat = value.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max + 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 40 ? cut.slice(0, space) : flat.slice(0, max)).replace(/[\s,.;:]+$/, '')}…`
}

/** Invisible spacing after the preview, so a client does not pull the first lines of the body into it. */
const PREVIEW_PAD = '&#847;&zwnj;&nbsp;'.repeat(60)

function siteHome(): string {
  return siteUrl()
}

/** Long unbroken words (a file name, an address) wrap instead of widening the email on a phone. */
const WRAP = 'overflow-wrap:anywhere;word-break:break-word;'

/** Outlook for Windows ignores margins on tables, so every block is spaced by padding on a wrapping cell. */
function spaced(inner: string, bottom: number): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 0 ${bottom}px;">${inner}</td></tr></table>`
}

const P = `margin:0 0 16px;font-family:${f.text};font-size:${s.body}px;line-height:1.6;color:${c.inkSoft};${WRAP}`

function renderHtml(spec: EmailSpec): string {
  const blocks: string[] = []

  for (const paragraph of spec.paragraphs ?? []) blocks.push(`<p class="em-soft" style="${P}">${textBlock(paragraph)}</p>`)

  if (spec.details?.length) {
    const rows = spec.details
      .map(
        (row) =>
          `<tr><td class="em-muted" width="${s.labelColumn}" style="width:${s.labelColumn}px;padding:8px 16px 8px 0;font-family:${f.text};font-size:${s.small}px;line-height:1.5;color:${c.inkMuted};vertical-align:top;">${escapeHtml(row.label)}</td>` +
          `<td class="em-text" style="padding:8px 0;font-family:${f.text};font-size:${s.small}px;line-height:1.5;color:${c.ink};font-weight:600;vertical-align:top;${WRAP}">${textBlock(row.value)}</td></tr>`,
      )
      .join('')
    blocks.push(spaced(`<table role="presentation" class="em-rule" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${c.line};border-bottom:1px solid ${c.line};">${rows}</table>`, s.space20))
  }

  if (spec.quote) {
    blocks.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 0 ${s.space20}px;">` +
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>` +
        `<td class="em-quote" style="padding:16px 20px;background:${c.paper};border-left:3px solid ${c.lineStrong};border-radius:4px;">` +
        `<p class="em-muted" style="margin:0 0 8px;font-family:${f.text};font-size:${s.micro}px;line-height:1.4;letter-spacing:0.04em;text-transform:uppercase;color:${c.inkMuted};">${escapeHtml(spec.quote.attribution)}</p>` +
        `<p class="em-text" style="margin:0;font-family:${f.text};font-size:${s.body}px;line-height:1.6;color:${c.ink};${WRAP}">${textBlock(spec.quote.text)}</p>` +
        `</td></tr></table></td></tr></table>`,
    )
  }

  const actionHref = spec.action ? safeHref(spec.action.url) : null
  if (spec.action && actionHref) {
    // A "bulletproof" button: the colour sits on the table cell, so Outlook (which ignores padding on links) still
    // draws a solid button, and the whole cell is the link in every other client.
    blocks.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:${s.space8}px 0 ${spec.action.showUrl ? s.space12 : 24}px;">` +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="em-button-wrap"><tr>` +
        `<td align="center" bgcolor="${c.signal}" class="em-button" style="border-radius:${s.buttonRadius}px;background:${c.signal};mso-padding-alt:14px 28px;">` +
        `<a href="${escapeHtml(actionHref)}" target="_blank" rel="noopener" style="display:inline-block;mso-line-height-rule:exactly;padding:14px 28px;font-family:${f.text};font-size:${s.body}px;line-height:1.2;font-weight:600;color:${c.paperRaised};text-decoration:none;border-radius:${s.buttonRadius}px;">${escapeHtml(spec.action.label)}</a>` +
        `</td></tr></table></td></tr></table>`,
    )
    if (spec.action.showUrl) {
      blocks.push(
        `<p class="em-muted" style="margin:0 0 24px;font-family:${f.text};font-size:${s.small}px;line-height:1.5;color:${c.inkMuted};">Or paste this address into your browser:<br>` +
          `<a href="${escapeHtml(actionHref)}" target="_blank" rel="noopener" class="em-link" style="color:${c.signal};text-decoration:underline;word-break:break-all;">${escapeHtml(actionHref)}</a></p>`,
      )
    }
  }

  const links = (spec.links ?? []).map((link) => ({ label: link.label, href: safeHref(link.url) })).filter((link): link is { label: string; href: string } => Boolean(link.href))
  if (links.length) {
    blocks.push(
      `<p style="margin:0 0 20px;font-family:${f.text};font-size:${s.small}px;line-height:1.8;${WRAP}">` +
        links.map((link) => `<a href="${escapeHtml(link.href)}" target="_blank" rel="noopener" class="em-link" style="color:${c.signal};text-decoration:underline;">${escapeHtml(link.label)}</a>`).join('<br>') +
        `</p>`,
    )
  }

  for (const note of spec.notes ?? []) blocks.push(`<p class="em-muted" style="margin:0 0 12px;font-family:${f.text};font-size:${s.small}px;line-height:1.5;color:${c.inkMuted};${WRAP}">${textBlock(note)}</p>`)

  const home = siteHome()
  const homeLabel = home.replace(/^https?:\/\//, '')

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(spec.subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>td, p, a, span { font-family: Arial, sans-serif !important; } h1, .em-brand { font-family: Georgia, serif !important; }</style><![endif]-->
<style>
  body { margin: 0; padding: 0; width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
  table { border-collapse: collapse; }
  a { color: ${c.signal}; }
  a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; font: inherit !important; }
  @media only screen and (max-width: 620px) {
    .em-container { width: 100% !important; }
    .em-gutter { padding-left: ${s.gutterPhone}px !important; padding-right: ${s.gutterPhone}px !important; }
    .em-heading { font-size: ${s.headingPhone}px !important; }
    .em-button-wrap { width: 100% !important; }
    .em-button a { display: block !important; }
  }
  @media (prefers-color-scheme: dark) {
    .em-page { background: ${d.page} !important; }
    .em-card { background: ${d.card} !important; border-color: ${d.line} !important; }
    .em-text, .em-heading { color: ${d.text} !important; }
    .em-soft { color: ${d.textSoft} !important; }
    .em-muted { color: ${d.textSoft} !important; }
    .em-kicker, .em-link, .em-brand { color: ${d.accent} !important; }
    .em-quote { background: ${d.page} !important; }
    .em-rule { border-color: ${d.line} !important; }
    a { color: ${d.accent} !important; }
    .em-button { background: ${d.accent} !important; }
    .em-button a { color: ${d.page} !important; }
  }
</style>
</head>
<body id="body" class="em-page" style="margin:0;padding:0;background:${c.paper};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${c.paper};opacity:0;">${escapeHtml(preview(spec.preheader))}${PREVIEW_PAD}</div>
<table role="presentation" class="em-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.paper};">
<tr><td align="center" style="padding:${s.space32}px ${s.space12}px;">
<table role="presentation" class="em-container" width="${s.width}" cellpadding="0" cellspacing="0" border="0" style="width:${s.width}px;max-width:100%;">
<tr><td class="em-gutter" style="padding:0 ${s.gutter}px 20px;">
<a href="${escapeHtml(home)}" target="_blank" rel="noopener" class="em-brand" style="font-family:${f.display};font-size:22px;font-weight:700;letter-spacing:0.02em;color:${c.signal};text-decoration:none;">KNEST</a>
</td></tr>
<tr><td>
<table role="presentation" class="em-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.paperRaised};border:1px solid ${c.line};border-radius:${s.radius}px;">
<tr><td class="em-gutter" style="padding:32px ${s.gutter}px 16px;">
<p class="em-kicker" style="margin:0 0 8px;font-family:${f.text};font-size:${s.micro}px;line-height:1.4;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${c.signal};">${escapeHtml(spec.kicker)}</p>
<h1 class="em-heading" style="margin:0 0 20px;font-family:${f.display};font-size:${s.heading}px;line-height:1.3;font-weight:600;color:${c.ink};${WRAP}">${escapeHtml(spec.heading)}</h1>
${blocks.join('\n')}
</td></tr>
</table>
</td></tr>
<tr><td class="em-gutter" style="padding:20px ${s.gutter}px 0;">
<p class="em-muted" style="margin:0 0 8px;font-family:${f.text};font-size:${s.micro}px;line-height:1.6;color:${c.inkMuted};">${textBlock(spec.reason)}</p>
<p class="em-muted" style="margin:0;font-family:${f.text};font-size:${s.micro}px;line-height:1.6;color:${c.inkMuted};">${escapeHtml(SITE_NAME)} &middot; <a href="${escapeHtml(home)}" target="_blank" rel="noopener" class="em-link" style="color:${c.inkMuted};text-decoration:underline;">${escapeHtml(homeLabel)}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

function renderText(spec: EmailSpec): string {
  const parts: string[] = [spec.heading]
  for (const paragraph of spec.paragraphs ?? []) parts.push(paragraph)
  if (spec.details?.length) parts.push(spec.details.map((row) => `${row.label}: ${row.value}`).join('\n'))
  if (spec.quote) parts.push(`${spec.quote.attribution}:\n\n${spec.quote.text}`)
  const actionHref = spec.action ? safeHref(spec.action.url) : null
  if (spec.action && actionHref) parts.push(`${spec.action.label}:\n${actionHref}`)
  const links = (spec.links ?? []).map((link) => ({ label: link.label, href: safeHref(link.url) })).filter((link) => link.href)
  if (links.length) parts.push(links.map((link) => `${link.label}: ${link.href}`).join('\n'))
  for (const note of spec.notes ?? []) parts.push(note)
  parts.push(`--\n${spec.reason}\n${SITE_NAME} · ${siteHome().replace(/^https?:\/\//, '')}`)
  return parts.join('\n\n')
}

/** Renders a spec into the subject, plain text and HTML that go to the outbox. */
export function renderEmail(spec: EmailSpec): RenderedEmail {
  return { subject: spec.subject, text: renderText(spec), html: renderHtml(spec) }
}
