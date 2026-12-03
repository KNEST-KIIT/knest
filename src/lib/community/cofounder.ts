import { countLinks, decodeCursor, linkLimitFor, normaliseText } from './rules'

/**
 * The co-founder side of the Community: the card fields, the directory filters, intro notes, message text and the
 * intro state machine. Pure functions only (no database, no session), so every rule is unit-tested and the server
 * module just applies them.
 */

// ------------------------------------------------------------------------------------------- co-founder card

export const COMMITMENTS = ['full_time', 'part_time', 'exploring'] as const
export type Commitment = (typeof COMMITMENTS)[number]

export const COMMITMENT_LABELS: Record<Commitment, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  exploring: 'Exploring',
}

export const CARD_LIMITS = {
  buildingMax: 400,
  lookingForMax: 400,
  areasMax: 6,
  tagMin: 2,
  tagMax: 30,
  filterMax: 60,
} as const

/** A tag as stored and compared: lower case, single spaces, a small set of characters. Null when it is not a usable tag. */
export function normaliseTag(input: string): string | null {
  const tag = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+#.&/-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (tag.length < CARD_LIMITS.tagMin || tag.length > CARD_LIMITS.tagMax) return null
  return tag
}

export type CardProfile = { building: string; lookingFor: string; commitment: Commitment | null; areas: string[] }
export type CardField = 'building' | 'lookingFor' | 'commitment' | 'areas'
export type CardProfileCheck = { ok: true; profile: CardProfile } | { ok: false; error: string; field: CardField }

function textBlock(value: unknown, max: number, label: string, field: 'building' | 'lookingFor'): { ok: true; value: string } | { ok: false; error: string; field: CardField } {
  if (value === undefined || value === null) return { ok: true, value: '' }
  if (typeof value !== 'string') return { ok: false, error: `Check ${label} and try again.`, field }
  const text = normaliseText(value)
  if (text.length > max) return { ok: false, error: `Keep ${label} under ${max} characters. You are ${text.length - max} over.`, field }
  if (countLinks(text) > 0) return { ok: false, error: `Leave links out of ${label}. Share them in a message once you are connected.`, field }
  return { ok: true, value: text }
}

/** Checks the co-founder part of a member's card. Everything is optional; links are not allowed on a card others browse. */
export function checkCardProfile(input: { building?: unknown; lookingFor?: unknown; commitment?: unknown; areas?: unknown }): CardProfileCheck {
  const building = textBlock(input.building, CARD_LIMITS.buildingMax, 'what you are building', 'building')
  if (!building.ok) return building
  const lookingFor = textBlock(input.lookingFor, CARD_LIMITS.lookingForMax, 'what you want in a co-founder', 'lookingFor')
  if (!lookingFor.ok) return lookingFor

  let commitment: Commitment | null = null
  if (input.commitment !== undefined && input.commitment !== null && input.commitment !== '') {
    commitment = COMMITMENTS.find((c) => c === input.commitment) ?? null
    if (!commitment) return { ok: false, error: 'Choose full-time, part-time or exploring.', field: 'commitment' }
  }

  const raw: unknown[] | null = Array.isArray(input.areas) ? input.areas : typeof input.areas === 'string' ? input.areas.split(',') : input.areas === undefined || input.areas === null ? [] : null
  if (!raw || raw.some((t) => typeof t !== 'string')) return { ok: false, error: 'Check your focus areas and try again.', field: 'areas' }
  const areas: string[] = []
  for (const t of raw as string[]) {
    if (t.trim().length === 0) continue
    const tag = normaliseTag(t)
    if (!tag) return { ok: false, error: `“${t.trim().slice(0, 30)}” is not a usable tag. Use ${CARD_LIMITS.tagMin} to ${CARD_LIMITS.tagMax} letters or numbers.`, field: 'areas' }
    if (!areas.includes(tag)) areas.push(tag)
  }
  if (areas.length > CARD_LIMITS.areasMax) return { ok: false, error: `Pick up to ${CARD_LIMITS.areasMax} focus areas. You have ${areas.length}.`, field: 'areas' }
  return { ok: true, profile: { building: building.value, lookingFor: lookingFor.value, commitment, areas } }
}

/** True when the member has filled in any part of their card (or has skills), so "recommended for you" has something to match. */
export function hasCardProfile(p: CardProfile, skills: readonly string[] = []): boolean {
  return p.building.trim().length > 0 || p.lookingFor.trim().length > 0 || p.commitment !== null || p.areas.length > 0 || skills.length > 0
}

/** The tags two members share (skills and areas on either side, compared as lower case), once each. */
export function sharedTags(mine: { skills: readonly string[]; areas: readonly string[] }, theirs: { skills: readonly string[]; areas: readonly string[] }): string[] {
  const own = new Set([...mine.skills, ...mine.areas].map((t) => t.trim().toLowerCase()).filter(Boolean))
  const out: string[] = []
  for (const t of [...theirs.skills, ...theirs.areas]) {
    const k = t.trim().toLowerCase()
    if (k && own.has(k) && !out.includes(k)) out.push(k)
  }
  return out
}

// ------------------------------------------------------------------------------------------------ directory filters

export const DIRECTORY_SORTS = ['relevance', 'newest'] as const
export type DirectorySort = (typeof DIRECTORY_SORTS)[number]

export type DirectoryFilters = { skill: string | null; school: string | null; commitment: Commitment | null; lookingFor: string | null; sort: DirectorySort }

function filterText(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = normaliseText(value).replace(/\s+/g, ' ')
  return text.length === 0 ? null : text.slice(0, CARD_LIMITS.filterMax)
}

/** Reads filters from a query string or form. Anything unrecognised is ignored rather than rejected: a stale link still loads. */
export function parseDirectoryFilters(input: Record<string, unknown>): DirectoryFilters {
  return {
    skill: filterText(input.skill)?.toLowerCase() ?? null,
    school: filterText(input.school),
    commitment: COMMITMENTS.find((c) => c === input.commitment) ?? null,
    lookingFor: filterText(input.lookingFor),
    sort: DIRECTORY_SORTS.find((s) => s === input.sort) ?? 'relevance',
  }
}

export const NO_FILTERS: DirectoryFilters = { skill: null, school: null, commitment: null, lookingFor: null, sort: 'relevance' }

/** Escapes % _ and \ so a typed filter is matched literally by ILIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export type DirectoryCursor = { score: number; at: Date; id: string }

/** A cursor for the relevance order (score, then newest). The score is part of the key so a page never repeats or skips a row. */
export function encodeDirectoryCursor(score: number, at: Date, id: string): string {
  return Buffer.from(`${score}|${at.toISOString()}|${id}`, 'utf8').toString('base64url')
}

export function decodeDirectoryCursor(value: string | null | undefined): DirectoryCursor | null {
  if (!value || value.length > 240) return null
  let raw: string
  try {
    raw = Buffer.from(value, 'base64url').toString('utf8')
  } catch {
    return null
  }
  const [score, iso, id, ...rest] = raw.split('|')
  if (!score || !iso || !id || rest.length > 0) return null
  if (!/^\d{1,3}$/.test(score)) return null
  const inner = decodeCursor(Buffer.from(`${iso}|${id}`, 'utf8').toString('base64url'))
  return inner ? { score: Number(score), at: inner.at, id: inner.id } : null
}

// ------------------------------------------------------------------------------------------------ intros and messages

export const INTRO_LIMITS = { noteMin: 10, noteMax: 300, linksMax: 1 } as const
export const MESSAGE_LIMITS = { bodyMax: 2000, pageSize: 50, pollSeconds: 8 } as const

export type IntroStatus = 'requested' | 'accepted' | 'declined' | 'withdrawn'
export const INTRO_STATUS_LABELS: Record<IntroStatus, string> = {
  requested: 'Waiting for a reply',
  accepted: 'Connected',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
}

export type TextCheck = { ok: true; text: string } | { ok: false; error: string }

export function checkIntroNote(input: unknown): TextCheck {
  const short = `Say why you want to connect, in at least ${INTRO_LIMITS.noteMin} characters.`
  if (typeof input !== 'string') return { ok: false, error: short }
  const text = normaliseText(input)
  if (text.length < INTRO_LIMITS.noteMin) return { ok: false, error: short }
  if (text.length > INTRO_LIMITS.noteMax) return { ok: false, error: `Keep your note under ${INTRO_LIMITS.noteMax} characters. You are ${text.length - INTRO_LIMITS.noteMax} over.` }
  if (countLinks(text) > INTRO_LIMITS.linksMax) return { ok: false, error: 'An intro note can have one link. Share more once you are connected.' }
  return { ok: true, text }
}

export function checkMessageText(input: unknown, joinedAt: Date, now: Date): TextCheck {
  if (typeof input !== 'string') return { ok: false, error: 'Write a message before you send.' }
  const text = normaliseText(input)
  if (text.length === 0) return { ok: false, error: 'Write a message before you send.' }
  if (text.length > MESSAGE_LIMITS.bodyMax) return { ok: false, error: `Keep it under ${MESSAGE_LIMITS.bodyMax.toLocaleString('en-IN')} characters. You are ${(text.length - MESSAGE_LIMITS.bodyMax).toLocaleString('en-IN')} over.` }
  const allowed = linkLimitFor(joinedAt, now)
  if (countLinks(text) > allowed) return { ok: false, error: `A message can have up to ${allowed} ${allowed === 1 ? 'link' : 'links'}. Remove ${countLinks(text) - allowed} to continue.` }
  return { ok: true, text }
}

export type IntroAction = 'accept' | 'decline' | 'withdraw'
export const INTRO_ACTIONS: readonly IntroAction[] = ['accept', 'decline', 'withdraw']

/** What an intro may do next, from its state and who is asking. Pure so the transitions are tested without a database. */
export function introTransition(status: IntroStatus, action: IntroAction, role: 'requester' | 'recipient'): { ok: true; next: IntroStatus } | { ok: false; error: string } {
  if (status !== 'requested') return { ok: false, error: 'That intro has already been answered.' }
  if (action === 'withdraw') return role === 'requester' ? { ok: true, next: 'withdrawn' } : { ok: false, error: 'Only the person who sent an intro can withdraw it.' }
  if (role !== 'recipient') return { ok: false, error: 'Only the person who received an intro can answer it.' }
  return { ok: true, next: action === 'accept' ? 'accepted' : 'declined' }
}

/** Whether a message from the other side is unread, given when this side last opened the thread. */
export function isUnread(messageAt: Date, readAt: Date | null): boolean {
  return readAt === null || messageAt.getTime() > readAt.getTime()
}
