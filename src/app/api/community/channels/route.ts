import { communityRoute, respond } from '@/server/community/http'
import { listChannels } from '@/server/community/service'

export async function GET() {
  return communityRoute(async () => respond(await listChannels()))
}
