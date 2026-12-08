import { communityRoute, readJson, respond } from '@/server/community/http'
import { setCardConsent } from '@/server/community/service'

/** Shows or hides the signed-in member's card in the member directory. The member is always taken from the session. */
export async function PATCH(request: Request) {
  return communityRoute(async () => {
    const body = (await readJson(request)) as { cardConsent?: unknown } | null
    return respond(await setCardConsent(body?.cardConsent))
  }, 'communityManage')
}
