import { communityRoute, cursorParam, respond } from '@/server/community/http'
import { listMembers } from '@/server/community/service'

/** The member directory: only people who joined, switched their card on and are not private. Never an email. */
export async function GET(request: Request) {
  return communityRoute(async () => respond(await listMembers(cursorParam(request, 'before'))))
}
