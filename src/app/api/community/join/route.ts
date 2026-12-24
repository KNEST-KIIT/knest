import { communityRoute, readJson, respond } from '@/server/community/http'
import { joinCommunity } from '@/server/community/service'

/** Joins the community: the 18+ confirmation is required, the card consent is a separate choice. */
export async function POST(request: Request) {
  return communityRoute(async () => respond(await joinCommunity(await readJson(request))), 'communityManage')
}
