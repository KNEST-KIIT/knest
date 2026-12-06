/**
 * Mentor introduction requests (PM-04). The pure rules: lengths, the open-request cap, the answer window and the
 * state machine. The server module applies them against the database.
 */

export const MENTOR_REQUEST_LIMITS = {
  messageMin: 20,
  messageMax: 600,
  responseMax: 400,
  /** A request nobody answers lapses after this many days, so a founder is never left waiting without end. */
  expiryDays: 14,
  /** Open requests one member may have at once, so one person cannot occupy every mentor. */
  maxOpenPerMember: 3,
  /** Open requests one mentor may hold at once, so a mentor is never buried. */
  maxOpenPerMentor: 10,
} as const

export type MentorRequestStatus = 'requested' | 'accepted' | 'declined' | 'withdrawn' | 'expired'
export type MentorRequestAction = 'accept' | 'decline' | 'withdraw'
export const MENTOR_REQUEST_ACTIONS: readonly MentorRequestAction[] = ['accept', 'decline', 'withdraw']

export const MENTOR_REQUEST_STATUS_LABELS: Record<MentorRequestStatus, string> = {
  requested: 'Waiting for the mentor',
  accepted: 'Accepted',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  expired: 'No answer in time',
}

export function expiryFor(now: Date): Date {
  return new Date(now.getTime() + MENTOR_REQUEST_LIMITS.expiryDays * 24 * 60 * 60 * 1000)
}

const clean = (value: string) => value.replace(/\s+/g, ' ').trim()

export type MessageCheck = { ok: true; text: string } | { ok: false; error: string }

export function checkRequestMessage(input: unknown): MessageCheck {
  if (typeof input !== 'string') return { ok: false, error: 'Tell the mentor what you would like help with.' }
  const text = input.replace(/\r\n/g, '\n').trim()
  if (text.length < MENTOR_REQUEST_LIMITS.messageMin) return { ok: false, error: `Write at least ${MENTOR_REQUEST_LIMITS.messageMin} characters so the mentor knows what you need.` }
  if (text.length > MENTOR_REQUEST_LIMITS.messageMax) return { ok: false, error: `Keep it under ${MENTOR_REQUEST_LIMITS.messageMax} characters.` }
  return { ok: true, text }
}

export function checkResponseNote(input: unknown): { ok: true; text: string | null } | { ok: false; error: string } {
  if (input === undefined || input === null || input === '') return { ok: true, text: null }
  if (typeof input !== 'string') return { ok: false, error: 'The note must be text.' }
  const text = clean(input)
  if (text.length > MENTOR_REQUEST_LIMITS.responseMax) return { ok: false, error: `Keep the note under ${MENTOR_REQUEST_LIMITS.responseMax} characters.` }
  return { ok: true, text: text || null }
}

/** Whether a still-open request has run out of time. */
export function isExpired(request: { status: MentorRequestStatus; expiresAt: Date }, now: Date): boolean {
  return request.status === 'requested' && request.expiresAt.getTime() <= now.getTime()
}

export function requestTransition(
  status: MentorRequestStatus,
  action: MentorRequestAction,
  role: 'requester' | 'mentor',
): { ok: true; next: MentorRequestStatus } | { ok: false; error: string } {
  if (status !== 'requested') return { ok: false, error: 'That request has already been answered.' }
  if (action === 'withdraw') return role === 'requester' ? { ok: true, next: 'withdrawn' } : { ok: false, error: 'Only the person who asked can withdraw a request.' }
  if (role !== 'mentor') return { ok: false, error: 'Only the mentor can answer a request.' }
  return { ok: true, next: action === 'accept' ? 'accepted' : 'declined' }
}
