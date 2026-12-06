export const MAX_REASON = 500

/** A reason typed by the actor, trimmed and bounded; null when none was given. Recorded in the audit trail with the change. */
export function cleanReason(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim().slice(0, MAX_REASON)
  return text === '' ? null : text
}
