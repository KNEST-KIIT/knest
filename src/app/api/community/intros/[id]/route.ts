import { communityRoute, readJson, respond } from '@/server/community/http'
import { answerIntro } from '@/server/community/connections'

/** Accept or decline an intro you received, or withdraw one you sent: { action: "accept" | "decline" | "withdraw" }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    const body = (await readJson(request)) as { action?: unknown } | null
    return respond(await answerIntro(id, body?.action))
  }, 'communityManage')
}
