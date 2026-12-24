import { cache } from 'react'
import { notFound, redirect, unstable_rethrow } from 'next/navigation'
import type { Session } from 'next-auth'
import { auth } from './index'
import { canAccessArea, type AdminArea, type PlatformRole, type StaffRole } from './roles'

export type SessionUser = Session['user']

/**
 * The §31 enforcement point.
 *
 * Every server action, route handler and protected page calls one of these as
 * its FIRST statement. Role checks inside components decide what to render and
 * are never the thing that keeps anyone out — a hidden button is not access
 * control.
 */

/**
 * Looks the session up and says whether the lookup itself failed. A failed lookup is not the same as
 * "nobody is signed in": during a database outage, treating it as a logout sends signed-in people to a
 * sign-in form that cannot work either, and they conclude their account is gone.
 *
 * Memoised per request with React's cache(): a dashboard render calls the guards four or more times (layout, page,
 * notifications, shell), and each lookup is three to five queries, so without this one page re-proves the same
 * identity a dozen times. Outside a render (route handlers, scripts) cache() simply calls through.
 */
const lookupSession = cache(async (): Promise<{ user: SessionUser | null; failed: boolean }> => {
  try {
    const session = await auth()
    return { user: session?.user ?? null, failed: false }
  } catch (error) {
    // Next signals "this render is dynamic" (and redirect/notFound) by throwing. Those
    // must reach Next, or a page that reads the session gets prerendered as if
    // nobody were signed in.
    unstable_rethrow(error)
    // Fail closed: a lookup failure never grants access, in every environment.
    // (A development-only mock user used to be returned here; it masked real
    // failures and was one NODE_ENV misconfiguration away from a bypass.)
    // Log the error object only. It never carries the session token.
    console.error('[auth] session lookup failed; treating request as signed out', error)
    return { user: null, failed: true }
  }
})

/**
 * A staff session that still owes the second factor is treated as an ordinary member everywhere (S-03):
 * the one choke point, so a check written as `user.staffRole` anywhere in the code fails closed. The
 * raw state stays on `staffMfa` for the page that resolves it.
 */
function withoutUnverifiedStaff(user: SessionUser | null): SessionUser | null {
  if (user && user.staffRole && (user.staffMfa === 'needs-verify' || user.staffMfa === 'needs-enrol')) return { ...user, staffRole: null }
  return user
}

export async function getSessionUser(): Promise<SessionUser | null> {
  return withoutUnverifiedStaff((await lookupSession()).user)
}

/** Requires any signed-in user. Redirects to login, preserving the destination. */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const { user, failed } = await lookupSession()
  // A page cannot tell a signed-in person from a stranger when the lookup broke. Show the error page
  // (which offers "Try again") instead of redirecting them to a sign-in that would also fail.
  if (failed) throw new Error('Session lookup failed')
  if (!user) {
    const target = returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : '/login'
    redirect(target)
  }
  return withoutUnverifiedStaff(user) as SessionUser
}

/**
 * Requires a signed-in user who has finished onboarding. Someone who signed up
 * but bailed halfway is sent back to finish rather than into a dashboard that
 * has nothing to personalise itself with (spec §09).
 */
export async function requireOnboardedUser(returnTo?: string): Promise<SessionUser> {
  const user = await requireUser(returnTo)
  if (!user.onboardingComplete) redirect(returnTo ? `/onboarding?next=${encodeURIComponent(returnTo)}` : '/onboarding')
  return user
}

export async function requirePlatformRole(
  ...roles: readonly PlatformRole[]
): Promise<SessionUser> {
  const user = await requireUser()
  if (!roles.includes(user.platformRole)) notFound()
  return user
}

/**
 * Requires staff. Responds with 404, not 403: confirming that /admin exists
 * tells an attacker where to point their effort.
 */
export async function requireStaff(): Promise<SessionUser & { staffRole: StaffRole }> {
  const user = (await lookupSession()).user
  if (!user?.staffRole) notFound()
  // Staff features need the second factor (S-03). Send the person to the one page that can satisfy it.
  if (user.staffMfa === 'needs-verify' || user.staffMfa === 'needs-enrol') redirect(MFA_PAGE)
  return user as SessionUser & { staffRole: StaffRole }
}

/** The one signed-in page that works before the staff second factor is satisfied. */
export const MFA_PAGE = '/dashboard/account/security'

export async function requireAdminArea(
  area: AdminArea,
): Promise<SessionUser & { staffRole: StaffRole }> {
  const user = await requireStaff()
  if (!canAccessArea(user.staffRole, area)) notFound()
  return user
}

/**
 * For route handlers and server actions, which need a value back rather than a
 * redirect. Throws `UnauthorizedError`, caught at the API boundary.
 */
export class UnauthorizedError extends Error {
  constructor(readonly status: 401 | 403 = 401) {
    super(status === 401 ? 'Not signed in' : 'Not permitted')
    this.name = 'UnauthorizedError'
  }
}

export async function requireUserOrThrow(): Promise<SessionUser> {
  const user = await getSessionUser()
  if (!user) throw new UnauthorizedError(401)
  return user
}

/** Private reads must derive authority from the session, never the caller's ID. */
export async function requireSelf(userId: string): Promise<SessionUser> {
  const user = await requireUserOrThrow()
  if (user.id !== userId) throw new UnauthorizedError(403)
  return user
}

/**
 * For the routes that RESOLVE the second factor (enrol, confirm, verify): the one place a staff session that
 * still owes it is let through, with its real staff role. Everything else uses the guards above.
 */
export async function requireStaffIdentityOrThrow(): Promise<SessionUser & { staffRole: StaffRole }> {
  const { user } = await lookupSession()
  if (!user) throw new UnauthorizedError(401)
  if (!user.staffRole) throw new UnauthorizedError(403)
  return user as SessionUser & { staffRole: StaffRole }
}

export async function requireStaffOrThrow(
  area?: AdminArea,
): Promise<SessionUser & { staffRole: StaffRole }> {
  const user = await requireUserOrThrow()
  if (!user.staffRole) throw new UnauthorizedError(403)
  if (area && !canAccessArea(user.staffRole, area)) throw new UnauthorizedError(403)
  return user as SessionUser & { staffRole: StaffRole }
}
