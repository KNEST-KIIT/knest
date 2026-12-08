const IST = '+05:30'
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** A strict YYYY-MM-DD, or null. `2026-02-30` is rejected rather than rolled over to March. */
export function parseDateOnly(value: string | undefined): string | null {
  if (!value || !DATE.test(value)) return null
  const d = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : value
}

/**
 * The instants a date range covers, in the site's own time zone (India): from the start of `from` up to, but not
 * including, the start of the day after `to`. Either end may be open. A range that ends before it begins yields null.
 */
export function auditRange(from?: string, to?: string): { start: Date | null; end: Date | null } | null {
  const f = parseDateOnly(from)
  const t = parseDateOnly(to)
  const start = f ? new Date(`${f}T00:00:00${IST}`) : null
  const end = t ? new Date(new Date(`${t}T00:00:00${IST}`).getTime() + 24 * 60 * 60 * 1000) : null
  if (start && end && end <= start) return null
  return { start, end }
}
