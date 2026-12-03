import { communityRoute, readJson, respond } from '@/server/community/http'
import { listIntros, sendIntro } from '@/server/community/connections'

/** The caller's intro inbox and the intros they sent. */
export async function GET() {
  return communityRoute(async () => respond(await listIntros()), 'communityPoll')
}

/** Sends one intro with a short note. The sender is the session's member; the intro limit is in the service. */
export async function POST(request: Request) {
  return communityRoute(async () => respond(await sendIntro(await readJson(request)), 201), 'communityManage')
}
