import type { Where } from 'payload'
import { getContentClient } from './payload-client'
import type { Mentor } from '@/payload/payload-types'
import { cachedRead, cachedReadOr } from './cache'

export type MentorFilters = {
  expertise?: string
}

const AVAILABILITY_ORDER: Record<string, number> = { open: 0, limited: 1, unavailable: 2 }

function availabilityRank(mentor: Mentor): number {
  return mentor.availability ? (AVAILABILITY_ORDER[mentor.availability] ?? 1) : 1
}

function byAvailability(a: Mentor, b: Mentor): number {
  return availabilityRank(a) - availabilityRank(b)
}

/**
 * Same discipline as the rest of src/server/content: overrideAccess:false,
 * no user context. Ordered open → limited → unavailable — an unavailable
 * mentor is still returned (never hidden), just ranked last, matching the
 * collection's own "honest over hiding" design intent.
 */
/** Empty means empty; failure throws (KN-01). No invented mentors. */
async function listMentorsUncached(filters: MentorFilters = {}) {
  const payload = await getContentClient()

  const where: Where = { and: [] }
  const and = where.and as Where[]
  if (filters.expertise) and.push({ expertise: { equals: filters.expertise } })

  const result = await payload.find({
    collection: 'mentors',
    where: and.length > 0 ? where : undefined,
    depth: 1,
    limit: 100,
    overrideAccess: false,
  })

  return [...result.docs].sort(byAvailability)
}

/**
 * Resolves a signed-in mentor's own public profile via Mentors.userId
 * (dashboard §4.1). A signed-in mentor account does not automatically have a
 * published Mentor document — staff review before publishing — so this can
 * legitimately return null; the caller renders an honest empty state rather
 * than treating it as an error.
 */
export async function getMentorByUserId(userId: string): Promise<Mentor | null> {
  try {
    const payload = await getContentClient()

    const result = await payload.find({
      collection: 'mentors',
      // overrideAccess skips the public published-only rule, so say it here: a draft has no public page to link to.
      where: { and: [{ userId: { equals: userId } }, { _status: { equals: 'published' } }] },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    })

    return result?.docs?.[0] ?? null
  } catch (error) {
    console.warn('Could not fetch mentor by user id:', error)
    return null
  }
}

async function getMentorBySlugUncached(slug: string): Promise<Mentor | null> {
  try {
    const payload = await getContentClient()

    const result = await payload.find({
      collection: 'mentors',
      where: { slug: { equals: slug } },
      depth: 1,
      limit: 1,
      overrideAccess: false,
    })

    return result?.docs?.[0] ?? null
  } catch (error) {
    // Rethrown so the cache never remembers a failure; the exported reader below turns it into null.
    throw error
  }
}

// Shared by every visitor and expired on any CMS change: see ./cache.ts.
export const listMentors = cachedRead('mentors.listMentors', listMentorsUncached)
export const getMentorBySlug = cachedReadOr('mentors.getMentorBySlug', getMentorBySlugUncached, null)
