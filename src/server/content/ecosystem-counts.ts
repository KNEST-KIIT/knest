import { cachedRead } from './cache'
import { getContentClient } from './payload-client'
import { UNKNOWN_COUNTS, type EcosystemCounts } from './ecosystem-types'

async function safeCount(label: string, run: () => Promise<{ totalDocs: number }>, strict: boolean): Promise<number | null> {
  try {
    return (await run()).totalDocs
  } catch (error) {
    // The cached read is strict: a failed count throws so the cache never stores a gap.
    if (strict) throw error
    // The homepage must survive a CMS outage; a failed count is simply not shown.
    console.error(`Homepage counter "${label}" unavailable:`, error)
    return null
  }
}

type CountedCollection = 'programs' | 'mentors' | 'startups' | 'infrastructure' | 'partners' | 'events'

async function readEcosystemCounts(strict: boolean): Promise<EcosystemCounts> {
  let payload: Awaited<ReturnType<typeof getContentClient>>
  try {
    payload = await getContentClient()
  } catch (error) {
    if (strict) throw error
    console.error('Homepage counters unavailable:', error)
    return UNKNOWN_COUNTS
  }

  const count = (collection: CountedCollection, where?: Parameters<typeof payload.count>[0]['where']) =>
    safeCount(collection, () => payload.count({ collection, where, overrideAccess: false }), strict)
  const partners = (type: string) => count('partners', { type: { equals: type } })

  const [programs, mentors, startups, upcomingEvents, spaces, industryPartners, investors, academicPartners, governmentPartners, communityPartners] =
    await Promise.all([
      count('programs'),
      count('mentors'),
      count('startups'),
      count('events', { startsAt: { greater_than_equal: new Date().toISOString() } }),
      count('infrastructure'),
      partners('industry'),
      partners('investor'),
      partners('academic'),
      partners('government'),
      partners('community'),
    ])

  return { programs, mentors, startups, upcomingEvents, spaces, industryPartners, investors, academicPartners, governmentPartners, communityPartners }
}

const readStrict = cachedRead('ecosystem-counts', () => readEcosystemCounts(true))

/**
 * Ten count queries ran against Postgres on every homepage visit. The counts are the same for every
 * visitor, so they share the content cache (five-minute backstop, expired at once by any CMS edit).
 * If any count fails the cache stores nothing and this visit falls back to the tolerant read, which
 * shows whatever counts did come back.
 */
export async function getEcosystemCounts(): Promise<EcosystemCounts> {
  try {
    return await readStrict()
  } catch {
    return readEcosystemCounts(false)
  }
}
