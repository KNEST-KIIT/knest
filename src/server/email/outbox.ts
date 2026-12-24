import { and, eq, inArray, lt, lte, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { auditLogs, emailOutbox } from '@/db/schema'
import { sendEmailDirect, type Message } from './send'

/**
 * Durable delivery for outgoing mail (see src/db/schema/email-outbox.ts).
 *
 * Lifecycle of a row: pending -> sent | expired | dead. `pending` rows are claimed with a lease
 * (their next_attempt_at is pushed out before sending), so two workers, or a worker and the
 * request that created the row, never send the same message at once.
 *
 * A `dead` row (every attempt failed) keeps its body for DEAD_BODY_RETENTION_MS so an operator
 * can resend it from /admin/mail once the cause is fixed; after that the body is blanked.
 * `sent` and `expired` rows are blanked at once.
 */

export const DEAD_BODY_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

export const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000
export const MAX_ATTEMPTS = 8
const LEASE_MS = 2 * 60 * 1000
/** How long a request waits for the first send attempt before leaving the rest to the worker. */
export const FIRST_ATTEMPT_WAIT_MS = 4_000
const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 3 * 60 * 60_000, 6 * 60 * 60_000, 12 * 60 * 60_000]

/** Delay before the next attempt, given how many attempts have already failed (1 = the first failure). */
export function backoffMs(failedAttempts: number): number {
  return BACKOFF_MS[Math.min(Math.max(failedAttempts, 1), BACKOFF_MS.length) - 1]!
}

/** Bounded, single-line, with no address list: provider messages can echo recipients. */
export function describeError(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return raw.replace(/\s+/g, ' ').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<address>').slice(0, 300)
}

async function attempt(id: string, message: Message): Promise<'sent' | 'retry' | 'dead'> {
  try {
    await sendEmailDirect(message)
  } catch (error) {
    const description = describeError(error)
    const [row] = await db
      .update(emailOutbox)
      .set({ attempts: sql`${emailOutbox.attempts} + 1`, lastError: description })
      .where(eq(emailOutbox.id, id))
      .returning({ attempts: emailOutbox.attempts, expiresAt: emailOutbox.expiresAt })
    const failed = row?.attempts ?? 1
    const expired = row ? row.expiresAt.getTime() <= Date.now() : false
    if (failed >= MAX_ATTEMPTS || expired) {
      await db
        .update(emailOutbox)
        .set(expired ? { status: 'expired', body: '', html: null } : { status: 'dead' })
        .where(eq(emailOutbox.id, id))
      console.error(`email_outbox_dead id=${id} attempts=${failed} reason=${expired ? 'expired' : 'attempts'} error=${description}`)
      return 'dead'
    }
    await db
      .update(emailOutbox)
      .set({ nextAttemptAt: new Date(Date.now() + backoffMs(failed)) })
      .where(eq(emailOutbox.id, id))
    console.error(`email_outbox_retry id=${id} attempts=${failed} error=${description}`)
    return 'retry'
  }
  // The message has gone. Recording that is bookkeeping: retry with short backoff before giving up
  // so the row is not left pending after delivery; never count this as a failed send.
  const markSent = () =>
    db.update(emailOutbox).set({ status: 'sent', sentAt: new Date(), body: '', html: null, lastError: null }).where(eq(emailOutbox.id, id))
  for (let attemptIdx = 0; attemptIdx < 3; attemptIdx++) {
    try {
      await markSent()
      break
    } catch (error) {
      if (attemptIdx === 2) {
        console.error(`email_outbox_mark_sent_failed id=${id} error=${describeError(error)}`)
      } else {
        await new Promise((resolve) => setTimeout(resolve, attemptIdx === 0 ? 100 : 300))
      }
    }
  }
  return 'sent'
}

/** Stores the message, then makes the first attempt. Never throws once the row is stored. */
export async function sendDurably(message: Message, ttlMs = DEFAULT_TTL_MS): Promise<void> {
  let id: string
  try {
    const [row] = await db
      .insert(emailOutbox)
      .values({
        toAddress: message.to,
        subject: message.subject,
        body: message.text,
        html: message.html ?? null,
        // Leased for the immediate attempt below.
        nextAttemptAt: new Date(Date.now() + LEASE_MS),
        expiresAt: new Date(Date.now() + ttlMs),
      })
      .returning({ id: emailOutbox.id })
    id = row!.id
  } catch (error) {
    console.error('email_outbox_unavailable', describeError(error))
    await sendEmailDirect(message)
    return
  }
  // The row is durable, so the person's request does not have to wait for a slow mail provider: past
  // this point the worker owns the retry. The attempt carries on in the background either way.
  let giveUp: ReturnType<typeof setTimeout> | undefined
  const waited = new Promise<void>((resolve) => {
    giveUp = setTimeout(resolve, FIRST_ATTEMPT_WAIT_MS)
  })
  const sending = attempt(id, message).then(
    () => undefined,
    (error) => console.error('email_outbox_attempt', describeError(error)),
  )
  await Promise.race([sending, waited])
  clearTimeout(giveUp)
}

export type RequeueResult = 'queued' | 'not_found' | 'not_resendable' | 'no_body'

/**
 * Puts a dead or expired message back in the queue and makes one attempt now (operator resend).
 * The row is locked while it is inspected, so two operators pressing Resend send it once.
 * Needs the stored body: once it has been blanked there is nothing to send.
 */
export async function requeue(id: string, actorUserId: string): Promise<RequeueResult> {
  const message = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(emailOutbox).where(eq(emailOutbox.id, id)).for('update')
    if (!row) return 'not_found' as const
    if (row.status !== 'dead' && row.status !== 'expired') return 'not_resendable' as const
    if (row.body === '') return 'no_body' as const
    await tx
      .update(emailOutbox)
      .set({
        status: 'pending',
        attempts: 0,
        lastError: null,
        nextAttemptAt: new Date(Date.now() + LEASE_MS),
        expiresAt: new Date(Date.now() + DEFAULT_TTL_MS),
      })
      .where(eq(emailOutbox.id, id))
    await tx.insert(auditLogs).values({
      actorUserId,
      action: 'email_resent',
      entityType: 'email_outbox',
      entityId: id,
      before: { status: row.status, attempts: row.attempts },
      after: { status: 'pending' },
    })
    return { to: row.toAddress, subject: row.subject, text: row.body, html: row.html }
  })
  if (typeof message === 'string') return message
  await attempt(id, message)
  return 'queued'
}

/** Sends every message that is due. Returns how many were attempted. Safe to call from several processes. */
export async function processDue(limit = 20): Promise<number> {
  await db
    .update(emailOutbox)
    .set({ body: '', html: null })
    .where(and(eq(emailOutbox.status, 'dead'), sql`${emailOutbox.body} <> ''`, lt(emailOutbox.createdAt, new Date(Date.now() - DEAD_BODY_RETENTION_MS))))
  const claimed = await db.transaction(async (tx) => {
    const due = await tx
      .select({ id: emailOutbox.id })
      .from(emailOutbox)
      .where(and(eq(emailOutbox.status, 'pending'), lte(emailOutbox.nextAttemptAt, new Date())))
      .orderBy(emailOutbox.nextAttemptAt)
      .limit(limit)
      .for('update', { skipLocked: true })
    if (due.length === 0) return []
    return tx
      .update(emailOutbox)
      .set({ nextAttemptAt: new Date(Date.now() + LEASE_MS) })
      .where(inArray(emailOutbox.id, due.map((r) => r.id)))
      .returning({ id: emailOutbox.id, to: emailOutbox.toAddress, subject: emailOutbox.subject, text: emailOutbox.body, html: emailOutbox.html, expiresAt: emailOutbox.expiresAt, lease: emailOutbox.nextAttemptAt })
  })
  for (const row of claimed) {
    if (row.expiresAt.getTime() <= Date.now()) {
      await db.update(emailOutbox).set({ status: 'expired', body: '', html: null }).where(eq(emailOutbox.id, row.id))
      console.error(`email_outbox_dead id=${row.id} reason=expired`)
      continue
    }
    // A batch of slow sends can outlast the claim's lease, and another process may then claim the rows still
    // waiting. Renew this row's lease only if it is still the one we set; if someone else holds it, skip it.
    const [mine] = await db
      .update(emailOutbox)
      .set({ nextAttemptAt: new Date(Date.now() + LEASE_MS) })
      .where(and(eq(emailOutbox.id, row.id), eq(emailOutbox.status, 'pending'), eq(emailOutbox.nextAttemptAt, row.lease)))
      .returning({ id: emailOutbox.id })
    if (!mine) continue
    await attempt(row.id, { to: row.to, subject: row.subject, text: row.text, html: row.html })
  }
  return claimed.length
}

const WORKER_BATCH = 20
const WORKER_MAX_BATCHES_PER_TICK = 6

/** Sends due messages in batches until one comes back short or the cap is reached. Returns how many were attempted. */
export async function drainDue(batch = WORKER_BATCH, maxBatches = WORKER_MAX_BATCHES_PER_TICK): Promise<number> {
  let total = 0
  for (let i = 0; i < maxBatches; i++) {
    const n = await processDue(batch)
    total += n
    if (n < batch) break
  }
  return total
}

let timer: ReturnType<typeof setInterval> | undefined

/** Starts the retry loop for this process (idempotent). */
export function startOutboxWorker(intervalMs = 30_000): void {
  if (timer) return
  let running = false
  timer = setInterval(() => {
    if (running) return
    running = true
    // A full batch means more is waiting (a bulk notice), so carry on for a few more batches this tick, then rest.
    // One batch per tick would take half an hour to send a thousand messages.
    drainDue(WORKER_BATCH, WORKER_MAX_BATCHES_PER_TICK)
      .catch((error) => console.error('email_outbox_worker', describeError(error)))
      .finally(() => {
        running = false
      })
  }, intervalMs)
  timer.unref?.()
}

/** Stops the retry loop cleanly during graceful shutdown. */
export function stopOutboxWorker(): void {
  if (!timer) return
  clearInterval(timer)
  timer = undefined
}
