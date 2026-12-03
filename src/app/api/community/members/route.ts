import { communityRoute, cursorParam, respond } from '@/server/community/http'
import { listMembers } from '@/server/community/directory'
import { parseDirectoryFilters } from '@/lib/community/cofounder'

/**
 * The member directory: only people who joined, switched their card on and are not private. Never an email.
 * Filters: skill, school, commitment, lookingFor. Sort: relevance (shared skills and areas, then newest) or newest.
 */
export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams)
  return communityRoute(async () => respond(await listMembers(parseDirectoryFilters(params), cursorParam(request, 'before'))))
}
