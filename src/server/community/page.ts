import { notFound, redirect } from 'next/navigation'
import type { Result } from './service'

export const COMMUNITY_HOME = '/dashboard/community'
export const COMMUNITY_JOIN = '/dashboard/community/join'

/**
 * For pages: returns the success value, or turns a failure into the right page response. A missing or
 * unreadable thing is a 404, someone who has not joined goes to the join gate, and anything else is an error
 * for the error boundary (it is not a state the member can fix by looking at a different page).
 */
export function unwrap<T extends object>(result: Result<T>): Extract<Result<T>, { ok: true }> {
  if (result.ok) return result
  if (result.code === 'not-found' || result.code === 'closed') notFound()
  if (result.code === 'not-joined') redirect(COMMUNITY_JOIN)
  throw new Error(result.error)
}
