import type { Adapter } from 'next-auth/adapters'

/**
 * Makes a deactivated account unable to hold a session (KN-10).
 *
 * `isActive` used to be checked only at password login and in the Payload
 * bridge, so a deactivated person kept every session they already had (up to 30
 * days) and Google sign-in ignored it. Every session read, whichever code asks
 * for it (`auth()`, the guards, the Payload strategy, /api/auth/session), goes
 * through the adapter's `getSessionAndUser`, so the check lives there: if the
 * user is inactive or no longer exists, the session row is deleted and the
 * request is treated as signed out.
 */
export function activeOnly(
  adapter: Adapter,
  isActive: (userId: string) => Promise<boolean>,
  /** True for people whose session must keep the lifetime it was created with (staff, S-03). */
  fixedLifetime: (userId: string) => Promise<boolean> = async () => false,
): Adapter {
  return {
    ...adapter,
    // Auth.js slides a database session out to its 30-day maxAge on the first request once the row is older than
    // updateAge. A staff session is created with 12 hours; without this it would be stretched to a month by its
    // first call, which defeats the shorter lifetime.
    async updateSession(patch) {
      const found = await adapter.getSessionAndUser?.(patch.sessionToken)
      if (!found) return null
      const userFlags = found.user as { staffRole?: string | null }
      const isFixed = userFlags.staffRole !== undefined ? Boolean(userFlags.staffRole) : await fixedLifetime(found.user.id)
      if (isFixed) return found.session
      return adapter.updateSession?.(patch) ?? null
    },
    async getSessionAndUser(sessionToken) {
      const found = await adapter.getSessionAndUser?.(sessionToken)
      if (!found) return found ?? null
      const userFlags = found.user as { isActive?: boolean }
      const active = userFlags.isActive !== undefined ? userFlags.isActive === true : await isActive(found.user.id)
      if (active) return found
      await adapter.deleteSession?.(sessionToken)
      return null
    },
  }
}
