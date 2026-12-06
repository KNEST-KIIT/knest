import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { sessions, users } from '@/db/schema'
import { STAFF_SESSION_MAX_AGE_SECONDS } from './mfa/service'

/**
 * Password sign-in, issued as a DATABASE session.
 *
 * Auth.js v5 refuses to pair its Credentials provider with the `database`
 * session strategy — credentials there force JWTs. JWTs cannot be revoked
 * server-side: a demoted admin would keep their access until the token expired,
 * which defeats the §31 guarantee that authorization is enforced on the server
 * on every request.
 *
 * So password logins skip the Credentials provider and mint the same session
 * row Auth.js creates for OAuth and email sign-ins. `auth()` then reads it
 * through the normal adapter path — one session mechanism for every provider,
 * and deleting the row logs the user out instantly.
 */

const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

/**
 * Matches Auth.js v5's own cookie naming, including the __Secure- prefix.
 *
 * Auth.js decides useSecureCookies from AUTH_URL's protocol when AUTH_URL
 * is set (@auth/core's createActionURL — verified by reading its source:
 * `config.useSecureCookies ?? url.protocol === "https:"`, and `url` there
 * comes from AUTH_URL/NEXTAUTH_URL first), NOT from NODE_ENV. Deciding by
 * NODE_ENV alone — the previous version of this function — diverges from
 * that the moment AUTH_URL is an http:// URL in a production build (this
 * repo's own .env.example sets exactly that for local use), which sets a
 * cookie auth() then can never find: login silently breaks. Verified live
 * by running a real `pnpm build && pnpm start` and signing in — auth()
 * returned null until this matched Auth.js's own signal.
 */
export function sessionCookieName(): string {
  const envUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL
  const secure = envUrl ? envUrl.startsWith('https://') : process.env.NODE_ENV === 'production'
  return secure ? '__Secure-authjs.session-token' : 'authjs.session-token'
}

export async function createDatabaseSession(userId: string, options: { mfaVerified?: boolean } = {}): Promise<void> {
  const sessionToken = randomBytes(32).toString('hex')
  // Staff sessions are short (S-03): a stolen cookie for an account that can read every applicant's documents
  // should not last a month.
  const owner = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { staffRole: true } })
  const maxAge = owner?.staffRole ? STAFF_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS
  const expires = new Date(Date.now() + maxAge * 1000)

  await db.insert(sessions).values({ sessionToken, userId, expires, mfaVerifiedAt: options.mfaVerified ? new Date() : null })

  const store = await cookies()
  const envUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL
  const secure = envUrl ? envUrl.startsWith('https://') : process.env.NODE_ENV === 'production'
  store.set(sessionCookieName(), sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
    expires,
  })
}

/** Deletes the row as well as the cookie, so the session is dead server-side. */
export async function destroyDatabaseSession(): Promise<void> {
  const store = await cookies()
  const name = sessionCookieName()
  const token = store.get(name)?.value

  if (token) await db.delete(sessions).where(eq(sessions.sessionToken, token))
  store.delete(name)
}

/** Revokes every session for a user — used when disabling an account or demoting staff. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId))
}

/** The token of the signed-in request's session cookie, for routes that must update that one session row. */
export async function currentSessionToken(): Promise<string | null> {
  const store = await cookies()
  return store.get(sessionCookieName())?.value ?? null
}
