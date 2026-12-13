import { sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { clientIpFromHeaders } from './client-ip'

type RateLimitConfig = { capacity: number; refillIntervalSeconds: number }

/**
 * One documented constant per limited route (PHASE-10-12-IMPLEMENTATION-PLAN.md
 * §4.1 acceptance criteria: the bucket size must be a named constant, not a
 * magic number). `refillIntervalSeconds` is how long a fully-drained bucket
 * takes to refill to `capacity` — not a request-per-second rate directly.
 */
export const RATE_LIMITS = {
  // Failed sign-ins per address. Campus networks share one address, so this is looser than a home line would need.
  login: { capacity: 20, refillIntervalSeconds: 15 * 60 },
  // Failed sign-ins per account (hashed e-mail), whatever address they come from. Looser than the per-address
  // limit so a stranger cannot lock a person out for long, tight enough to stop a distributed guess.
  loginAccount: { capacity: 10, refillIntervalSeconds: 60 * 60 },
  signup: { capacity: 5, refillIntervalSeconds: 60 * 60 },
  passwordResetRequest: { capacity: 5, refillIntervalSeconds: 60 * 60 },
  applicationStart: { capacity: 10, refillIntervalSeconds: 60 * 60 },
  fileUpload: { capacity: 20, refillIntervalSeconds: 60 * 60 },
  // Every accepted upload is scanned at a per-GB and per-object price. One bucket for the whole site bounds the cost of
  // many accounts uploading at once; it is far above a deadline rush, so ordinary use never meets it.
  fileUploadAll: { capacity: 1200, refillIntervalSeconds: 60 * 60 },
  fileDownload: { capacity: 120, refillIntervalSeconds: 60 * 60 },
  // The upload form asks "is it checked yet?" every few seconds while a file is waiting for its verdict.
  documentStatus: { capacity: 900, refillIntervalSeconds: 60 * 60 },
  // Fire-and-forget selector clicks: far above what a person produces, far below flooding.
  analyticsTrack: { capacity: 60, refillIntervalSeconds: 10 * 60 },
  // Public contact form: a person sends a few, a bot sends hundreds.
  // Public site search fans out to five collections per request, so it is bounded per address.
  search: { capacity: 40, refillIntervalSeconds: 10 * 60 },
  // Anonymous reads of the CMS REST API (S-08). The site itself reads the CMS in-process, so only outside callers land
  // here; signed-in staff are never counted.
  cmsRead: { capacity: 120, refillIntervalSeconds: 10 * 60 },
  enquirySubmit: { capacity: 3, refillIntervalSeconds: 60 * 60 },
  // Its own bucket: a campus shares one address, and asking to be told about a program must not use up the contact form's three.
  programNotify: { capacity: 10, refillIntervalSeconds: 60 * 60 },
  // Sends an e-mail: bounded per address as well as per connection.
  verifySend: { capacity: 5, refillIntervalSeconds: 60 * 60 },
  // Verification mail per mailbox, from any number of connections (S-05).
  verifySendAddress: { capacity: 3, refillIntervalSeconds: 60 * 60 },
  // Second-factor codes (S-03): per account and per address. Six digits are guessable without a ceiling.
  mfaAttempt: { capacity: 8, refillIntervalSeconds: 15 * 60 },
  mfaAttemptIp: { capacity: 30, refillIntervalSeconds: 15 * 60 },
  // Auth.js's own POST routes (sign-out and the like), which do not pass the Google start limiter (S-06).
  authjsPost: { capacity: 60, refillIntervalSeconds: 15 * 60 },
  // Guessing a 256-bit token is hopeless; this stops hammering anyway.
  tokenConfirm: { capacity: 20, refillIntervalSeconds: 60 * 60 },
  // Autosave while typing: generous, but not unlimited.
  answerSave: { capacity: 600, refillIntervalSeconds: 60 * 60 },
  onboardingStep: { capacity: 120, refillIntervalSeconds: 60 * 60 },
  profileUpdate: { capacity: 60, refillIntervalSeconds: 60 * 60 },
  eventRegister: { capacity: 60, refillIntervalSeconds: 60 * 60 },
  notificationRead: { capacity: 300, refillIntervalSeconds: 60 * 60 },
  labRequest: { capacity: 20, refillIntervalSeconds: 60 * 60 },
  // Staff and administrator writes (review decisions, member changes, enquiries, lab management):
  // a reviewer clears a queue quickly, a stolen session should not be able to churn the system.
  staffAction: { capacity: 600, refillIntervalSeconds: 60 * 60 },
  // Staff invitations send mail to outside addresses, so they are held well below ordinary staff writes.
  staffInvite: { capacity: 30, refillIntervalSeconds: 60 * 60 },
  // Accepting an invitation by token: a guess at a link is worth nothing, but the endpoint is still bounded.
  inviteAccept: { capacity: 20, refillIntervalSeconds: 60 * 60 },
  // Lab decisions, cancellations, responses, attendance and management changes by a signed-in member.
  labAction: { capacity: 120, refillIntervalSeconds: 60 * 60 },
  // Availability reads while a person browses dates; far above human use.
  labAvailability: { capacity: 240, refillIntervalSeconds: 60 * 60 },
  // QR attendance: scan batches, key registration, roster and state reads from one signed-in person.
  labScan: { capacity: 600, refillIntervalSeconds: 60 * 60 },
  // Community (docs/community/COMMUNITY-SPEC.md section 5). A new member gets half the posts of an established one.
  communityPost: { capacity: 6, refillIntervalSeconds: 60 * 60 },
  communityPostNewMember: { capacity: 3, refillIntervalSeconds: 60 * 60 },
  communityReply: { capacity: 30, refillIntervalSeconds: 60 * 60 },
  communityReaction: { capacity: 120, refillIntervalSeconds: 60 * 60 },
  communityReport: { capacity: 10, refillIntervalSeconds: 24 * 60 * 60 },
  communityDirectory: { capacity: 120, refillIntervalSeconds: 10 * 60 },
  // Co-founder intros and messages. An intro is a request on someone else's attention, so it is scarce; messages are
  // generous for a real conversation but cannot be a flood. Polling a thread or the inbox has its own, larger bucket.
  communityIntro: { capacity: 5, refillIntervalSeconds: 24 * 60 * 60 },
  communityMessage: { capacity: 60, refillIntervalSeconds: 60 * 60 },
  communityPoll: { capacity: 900, refillIntervalSeconds: 60 * 60 },
  // Reads of channels and threads, and the small writes (join, block, card setting): far above human use.
  communityRead: { capacity: 600, refillIntervalSeconds: 60 * 60 },
  communityManage: { capacity: 60, refillIntervalSeconds: 60 * 60 },
  // One bucket for the whole site bounds what many accounts posting at once can cost.
  communityPostAll: { capacity: 600, refillIntervalSeconds: 60 * 60 },
  // Mentor introduction requests (PM-04): a request spends a mentor's attention, so it is scarce per person.
  mentorRequest: { capacity: 5, refillIntervalSeconds: 24 * 60 * 60 },
  // Answering, withdrawing and the small affiliation and review writes by a signed-in member.
  memberAction: { capacity: 60, refillIntervalSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitConfig>

/**
 * A Postgres-backed token bucket — one atomic UPSERT per check, no Redis
 * (§4.1: not needed at this scale). The bucket starts full; each check
 * refills it continuously by elapsed-time × (capacity / refillIntervalSeconds)
 * before consuming one token. A drained bucket is allowed to drift to -1, and
 * no further, so a burst of already-rejected requests doesn't push the debt
 * (and so the recovery time) out any further than a single rejected attempt
 * would.
 */
export async function checkRateLimit(key: string, config: RateLimitConfig): Promise<boolean> {
  const refillPerSecond = config.capacity / config.refillIntervalSeconds

  const result = await db.execute<{ tokens: number }>(sql`
    INSERT INTO app.rate_limits AS rl (key, tokens, updated_at)
    VALUES (${key}, ${config.capacity - 1}, now())
    ON CONFLICT (key) DO UPDATE SET
      tokens = GREATEST(
        -1,
        LEAST(
          ${config.capacity}::double precision,
          rl.tokens + EXTRACT(EPOCH FROM (now() - rl.updated_at)) * ${refillPerSecond}::double precision
        ) - 1
      ),
      updated_at = now()
    RETURNING tokens
  `)

  const tokens = result.rows[0]?.tokens
  return tokens !== undefined && Number(tokens) >= 0
}

/**
 * True while the bucket still has a token, without spending one. Used where only failures should
 * count (sign-in per account): a successful login must never push an account towards a lockout.
 * A missing bucket is a full bucket.
 */
export async function hasRateLimitCapacity(key: string, config: RateLimitConfig): Promise<boolean> {
  const refillPerSecond = config.capacity / config.refillIntervalSeconds
  const result = await db.execute<{ tokens: number }>(sql`
    SELECT LEAST(
      ${config.capacity}::double precision,
      tokens + EXTRACT(EPOCH FROM (now() - updated_at)) * ${refillPerSecond}::double precision
    ) AS tokens
    FROM app.rate_limits WHERE key = ${key}
  `)
  const tokens = result.rows[0]?.tokens
  return tokens === undefined || Number(tokens) >= 1
}

/**
 * Gives back one token spent by checkRateLimit. For routes that spend BEFORE the work (so a concurrent burst
 * cannot all pass a check-then-charge gap) and credit back when the attempt turns out not to be a failure.
 * Capped at capacity; a bucket that no longer exists is already full.
 */
export async function refundRateLimit(key: string, config: RateLimitConfig): Promise<void> {
  const refillPerSecond = config.capacity / config.refillIntervalSeconds
  await db.execute(sql`
    UPDATE app.rate_limits SET
      tokens = LEAST(
        ${config.capacity}::double precision,
        tokens + EXTRACT(EPOCH FROM (now() - updated_at)) * ${refillPerSecond}::double precision + 1
      ),
      updated_at = now()
    WHERE key = ${key}
  `)
}

/** IP-keyed limits use the address from the trusted source for this deployment (see client-ip.ts). */
export function clientIp(request: Request): string {
  return clientIpFromHeaders((name) => request.headers.get(name), process.env)
}

export class RateLimitError extends Error {
  constructor() {
    super('Too many requests')
    this.name = 'RateLimitError'
  }
}

/** Throws RateLimitError instead of returning a boolean, for call sites that just want to bail out. */
export async function enforceRateLimit(key: string, config: RateLimitConfig): Promise<void> {
  const allowed = await checkRateLimit(key, config)
  if (!allowed) throw new RateLimitError()
}
