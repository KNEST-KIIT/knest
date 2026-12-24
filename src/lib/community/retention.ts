/**
 * Community retention (docs/community/COMMUNITY-SPEC.md, retention). The PERIOD IS A CONFIG VALUE, not a constant:
 * counsel has not signed off the numbers (launch checklist, decision 3), so the owner sets them in the environment
 * and the defaults below are only the spec's proposal.
 *
 *   COMMUNITY_MESSAGE_RETENTION_MONTHS  message bodies are deleted this long after the conversation's last activity
 *   COMMUNITY_REPORT_RETENTION_MONTHS   handled reports (and their moderation audit rows) are deleted this long after handling
 *
 * Open reports are never deleted, whatever their age. A value of 0 or a non-number is rejected and the default is
 * used, so a typo cannot delete everything today.
 */

export const DEFAULT_MESSAGE_RETENTION_MONTHS = 12
export const DEFAULT_REPORT_RETENTION_MONTHS = 24
export const MIN_RETENTION_MONTHS = 1
export const MAX_RETENTION_MONTHS = 120

type Env = Record<string, string | undefined>

function months(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback
  if (!/^\d+$/.test(raw.trim())) return fallback
  const value = Number(raw.trim())
  return value >= MIN_RETENTION_MONTHS && value <= MAX_RETENTION_MONTHS ? value : fallback
}

export type RetentionConfig = { messageMonths: number; reportMonths: number }

export function retentionConfig(env: Env = process.env): RetentionConfig {
  return {
    messageMonths: months(env.COMMUNITY_MESSAGE_RETENTION_MONTHS, DEFAULT_MESSAGE_RETENTION_MONTHS),
    reportMonths: months(env.COMMUNITY_REPORT_RETENTION_MONTHS, DEFAULT_REPORT_RETENTION_MONTHS),
  }
}

/** The instant before which activity counts as old, `monthsAgo` calendar months before `now` (UTC). */
export function retentionCutoff(now: Date, monthsAgo: number): Date {
  const d = new Date(now.getTime())
  d.setUTCMonth(d.getUTCMonth() - monthsAgo)
  return d
}
