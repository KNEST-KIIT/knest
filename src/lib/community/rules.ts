/**
 * The Community's pure rules: lengths, link limits, edit window, cursors, sanction timing and what a moderator may
 * do. No database and no session in here, so every rule is unit-tested and the server module only applies them.
 */

export const LIMITS = {
  titleMax: 120,
  postBodyMax: 4000,
  replyBodyMax: 2000,
  noteMax: 500,
  reasonMin: 5,
  reasonMax: 500,
  /** A member may edit their own post for this long after writing it. */
  editWindowMs: 15 * 60 * 1000,
  /** Members newer than this get the tighter link and rate limits. */
  newMemberDays: 7,
  /** The "New here" badge shows for this long. */
  newBadgeDays: 14,
  linksNewMember: 1,
  linksMember: 5,
  pageSize: 20,
  replyPageSize: 50,
  directoryPageSize: 24,
} as const

export const REACTION_KINDS = ['helpful', 'inspiring', 'same', 'congrats'] as const
export type ReactionKind = (typeof REACTION_KINDS)[number]

export const REACTION_LABELS: Record<ReactionKind, string> = {
  helpful: 'Helpful',
  inspiring: 'Inspiring',
  same: 'Same here',
  congrats: 'Congrats',
}

export const REPORT_REASONS = ['spam', 'harassment', 'unsafe', 'impersonation', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam or advertising',
  harassment: 'Harassment or hate',
  unsafe: 'Unsafe or illegal',
  impersonation: 'Pretending to be someone else',
  other: 'Something else',
}

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

/** Normalises what a person typed: one newline style, no control characters, no runs of blank lines, trimmed. */
export function normaliseText(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const URL_PATTERN = /https?:\/\/[^\s<>()[\]]+/gi
const MARKDOWN_LINK = /\[[^\]\n]*\]\(\s*(https?:\/\/[^\s)]+)\s*\)/gi

/** Counts distinct links in a body: markdown links and bare addresses, once each. Used for the new-member link limit. */
export function countLinks(body: string): number {
  const found = new Set<string>()
  for (const m of body.matchAll(MARKDOWN_LINK)) found.add((m[1] ?? '').toLowerCase())
  const withoutMarkdown = body.replace(MARKDOWN_LINK, ' ')
  for (const m of withoutMarkdown.matchAll(URL_PATTERN)) found.add(m[0].toLowerCase().replace(/[.,;:!?]+$/, ''))
  return found.size
}

export function isNewMember(joinedAt: Date, now: Date): boolean {
  return now.getTime() - joinedAt.getTime() < LIMITS.newMemberDays * DAY_MS
}

export function showsNewBadge(joinedAt: Date, now: Date): boolean {
  return now.getTime() - joinedAt.getTime() < LIMITS.newBadgeDays * DAY_MS
}

export function linkLimitFor(joinedAt: Date, now: Date): number {
  return isNewMember(joinedAt, now) ? LIMITS.linksNewMember : LIMITS.linksMember
}

export type TextCheck = { ok: true; title: string | null; body: string } | { ok: false; error: string }

/** Checks a post or reply before it is written. `kind` decides the length limit and whether a title is allowed. */
export function checkPostText(input: { title?: unknown; body?: unknown }, kind: 'post' | 'reply', joinedAt: Date, now: Date): TextCheck {
  if (typeof input.body !== 'string') return { ok: false, error: 'Write something before you post.' }
  const body = normaliseText(input.body)
  if (body.length === 0) return { ok: false, error: 'Write something before you post.' }
  const max = kind === 'post' ? LIMITS.postBodyMax : LIMITS.replyBodyMax
  if (body.length > max) return { ok: false, error: `Keep it under ${max.toLocaleString('en-IN')} characters. You are ${(body.length - max).toLocaleString('en-IN')} over.` }

  let title: string | null = null
  if (input.title !== undefined && input.title !== null && input.title !== '') {
    if (kind === 'reply') return { ok: false, error: 'A reply has no title.' }
    if (typeof input.title !== 'string') return { ok: false, error: 'Check the title and try again.' }
    title = normaliseText(input.title).replace(/\n+/g, ' ')
    if (title.length > LIMITS.titleMax) return { ok: false, error: `Keep the title under ${LIMITS.titleMax} characters.` }
    if (title.length === 0) title = null
  }

  const links = countLinks(body)
  const allowed = linkLimitFor(joinedAt, now)
  if (links > allowed) {
    return {
      ok: false,
      error:
        allowed === LIMITS.linksNewMember
          ? 'New members can add one link per post for their first week. Remove a link, or add the rest in a reply later.'
          : `A post can have up to ${allowed} links. Remove ${links - allowed} to continue.`,
    }
  }
  return { ok: true, title, body }
}

/** A key that makes the same message typed twice, with different spacing or capitals, compare equal. */
export function duplicateKey(body: string): string {
  return body.toLowerCase().replace(/\s+/g, ' ').trim()
}

export function withinEditWindow(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() <= LIMITS.editWindowMs
}

// ---------------------------------------------------------------------------------------------------- cursors

export type Cursor = { at: Date; id: string }

/** An opaque cursor for "older than this": the time and id of the last row sent. Time alone would skip rows that tie. */
export function encodeCursor(at: Date, id: string): string {
  return Buffer.from(`${at.toISOString()}|${id}`, 'utf8').toString('base64url')
}

export function decodeCursor(value: string | null | undefined): Cursor | null {
  if (!value || value.length > 200) return null
  let raw: string
  try {
    raw = Buffer.from(value, 'base64url').toString('utf8')
  } catch {
    return null
  }
  const [iso, id, ...rest] = raw.split('|')
  if (!iso || !id || rest.length > 0) return null
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(iso)) return null
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return null
  return { at, id }
}

// ------------------------------------------------------------------------------------------------ member state

export type MemberStanding = { mutedUntil: Date | null; suspendedUntil: Date | null }

export function isSuspended(state: MemberStanding, now: Date): boolean {
  return state.suspendedUntil !== null && state.suspendedUntil.getTime() > now.getTime()
}

export function isMuted(state: MemberStanding, now: Date): boolean {
  return state.mutedUntil !== null && state.mutedUntil.getTime() > now.getTime()
}

export type Standing = { ok: true } | { ok: false; code: 'suspended' | 'muted'; error: string }

/** Whether a joined member may write (post, reply, react). Suspended members may not even read. */
export function writeStanding(state: MemberStanding, now: Date): Standing {
  if (isSuspended(state, now)) return { ok: false, code: 'suspended', error: 'Your community access is paused. Check your notifications for details.' }
  if (isMuted(state, now)) return { ok: false, code: 'muted', error: 'You can read the community but not post right now. Check your notifications for details.' }
  return { ok: true }
}

// -------------------------------------------------------------------------------------------------- moderation

export const MODERATION_ACTIONS = ['hide', 'remove', 'warn', 'mute', 'suspend', 'dismiss'] as const
export type ModerationAction = (typeof MODERATION_ACTIONS)[number]

export const MODERATION_ACTION_LABELS: Record<ModerationAction, string> = {
  hide: 'Hide the post (reversible)',
  remove: 'Remove the post',
  warn: 'Warn the member',
  mute: 'Mute the member (read only)',
  suspend: 'Suspend the member',
  dismiss: 'Dismiss the report',
}

/** Sanction lengths, in hours. A duration is required for mute and suspend and refused for everything else. */
export const SANCTION_HOURS = { '24h': 24, '7d': 7 * 24, '30d': 30 * 24 } as const
export type SanctionDuration = keyof typeof SANCTION_HOURS
const MUTE_DURATIONS: readonly SanctionDuration[] = ['24h', '7d']
const SUSPEND_DURATIONS: readonly SanctionDuration[] = ['7d', '30d']

/** Three actioned strikes pause a member for seven days pending review. */
export const AUTO_RESTRICT_AT_STRIKES = 3
export const AUTO_RESTRICT_DAYS = 7

export type ModerationCheck = { ok: true; action: ModerationAction; reason: string; duration: SanctionDuration | null } | { ok: false; error: string }

export function checkModeration(input: { action?: unknown; reason?: unknown; duration?: unknown }, targetType: 'post' | 'user' | 'message'): ModerationCheck {
  const action = MODERATION_ACTIONS.find((a) => a === input.action)
  if (!action) return { ok: false, error: 'Choose what to do with this report.' }
  if (typeof input.reason !== 'string') return { ok: false, error: 'Write the reason for this decision. It is kept in the audit trail.' }
  const reason = normaliseText(input.reason)
  if (reason.length < LIMITS.reasonMin) return { ok: false, error: `Write the reason for this decision, at least ${LIMITS.reasonMin} characters. It is kept in the audit trail.` }
  if (reason.length > LIMITS.reasonMax) return { ok: false, error: `Keep the reason under ${LIMITS.reasonMax} characters.` }
  if ((action === 'hide' || action === 'remove') && targetType !== 'post') return { ok: false, error: 'Only a post can be hidden or removed. For a profile, warn, mute or suspend the member.' }

  let duration: SanctionDuration | null = null
  if (action === 'mute' || action === 'suspend') {
    const allowed = action === 'mute' ? MUTE_DURATIONS : SUSPEND_DURATIONS
    duration = allowed.find((d) => d === input.duration) ?? null
    if (!duration) return { ok: false, error: `Choose how long: ${allowed.join(' or ')}.` }
  } else if (input.duration !== undefined && input.duration !== null && input.duration !== '') {
    return { ok: false, error: 'A length applies only to mute and suspend.' }
  }
  return { ok: true, action, reason, duration }
}

export function sanctionEnd(duration: SanctionDuration, now: Date): Date {
  return new Date(now.getTime() + SANCTION_HOURS[duration] * HOUR_MS)
}

/** The later of two end times, so a short sanction never shortens a longer one already running. */
export function laterOf(a: Date | null, b: Date): Date {
  return a && a.getTime() > b.getTime() ? a : b
}

/** What each action does to the reported report: it is "actioned" unless it is a dismissal. */
export function reportStatusFor(action: ModerationAction): 'actioned' | 'dismissed' {
  return action === 'dismiss' ? 'dismissed' : 'actioned'
}

/** Actions that count as a strike against the member whose content was reported. */
export function countsAsStrike(action: ModerationAction): boolean {
  return action === 'hide' || action === 'remove' || action === 'warn'
}

// ----------------------------------------------------------------------------------------------- directory

/** The one line a card shows for what a member is building: the bio's first line, trimmed to a readable length. */
export function oneLine(text: string | null | undefined, max = 140): string {
  if (!text) return ''
  const line = (text.split('\n').find((l) => l.trim().length > 0) ?? '').trim()
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line
}
