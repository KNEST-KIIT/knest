import { communityRoute, respond } from '@/server/community/http'
import { listConversations } from '@/server/community/connections'

/** The caller's accepted conversations with unread counts. Polled by the inbox. */
export async function GET() {
  return communityRoute(async () => respond(await listConversations()), 'communityPoll')
}
