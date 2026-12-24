import { and, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { emailOutbox, sessions, verificationTokens } from '@/db/schema'

/**
 * Removes rows that can never be used again. Nothing here deletes anything a person or an auditor could
 * still need: an expired session cannot sign anyone in, an expired token cannot verify anything, and a
 * rate-limit bucket idle for longer than its refill time is indistinguishable from a new one.
 */

/** A bucket refills completely within the longest window in RATE_LIMITS (one hour); two days is far past it. */
export const RATE_LIMIT_IDLE_MS = 2 * 24 * 60 * 60 * 1000

/** Finished outbox rows (sent, expired, dead) keep an address and a subject; thirty days is long enough to investigate a complaint (BE-09, BE-15). */
export const OUTBOX_RETENTION_MS = 30 * 24 * 60 * 60 * 1000

export type CleanupResult = { sessions: number; tokens: number; rateLimits: number; outbox: number }

export async function cleanupExpired(now = new Date()): Promise<CleanupResult> {
  const idle = new Date(now.getTime() - RATE_LIMIT_IDLE_MS)
  const outboxCutoff = new Date(now.getTime() - OUTBOX_RETENTION_MS)
  const [expiredSessions, expiredTokens, idleBuckets, finished] = await Promise.all([
    db.delete(sessions).where(lt(sessions.expires, now)),
    db.delete(verificationTokens).where(lt(verificationTokens.expires, now)),
    db.execute(sql`DELETE FROM app.rate_limits WHERE updated_at < ${idle}`),
    db.delete(emailOutbox).where(and(inArray(emailOutbox.status, ['sent', 'expired', 'dead']), lt(emailOutbox.createdAt, outboxCutoff))),
  ])
  return {
    sessions: expiredSessions.rowCount ?? 0,
    tokens: expiredTokens.rowCount ?? 0,
    rateLimits: idleBuckets.rowCount ?? 0,
    outbox: finished.rowCount ?? 0,
  }
}

const DAY_MS = 24 * 60 * 60 * 1000
let startupTimer: ReturnType<typeof setTimeout> | undefined
let timer: ReturnType<typeof setInterval> | undefined

/** Runs once shortly after start and then daily, inside the web process (a single host, and the deletes are idempotent). */
export function startCleanupWorker(): void {
  if (timer) return
  const run = () =>
    cleanupExpired()
      .then((result) => console.log(`maintenance_cleanup sessions=${result.sessions} tokens=${result.tokens} rate_limits=${result.rateLimits} outbox=${result.outbox}`))
      .catch((error) => console.error('maintenance_cleanup_failed', error instanceof Error ? error.message : String(error)))
  startupTimer = setTimeout(run, 10 * 60 * 1000)
  startupTimer.unref?.()
  timer = setInterval(run, DAY_MS)
  timer.unref?.()
}

export function stopCleanupWorker(): void {
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = undefined
  }
  if (timer) {
    clearInterval(timer)
    timer = undefined
  }
}
