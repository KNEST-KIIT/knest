import { createMentorRequest } from '@/server/mentors/requests'
import { memberRoute, readJson, respond } from '@/server/mentors/http'

/** A signed-in member asks the mentor behind a public profile for an introduction. Body: { slug, need?, message }. */
export async function POST(request: Request) {
  return memberRoute(async () => {
    const body = (await readJson(request)) as { slug?: unknown; need?: unknown; message?: unknown } | null
    return respond(await createMentorRequest(body?.slug, { need: body?.need, message: body?.message }), 201)
  })
}
