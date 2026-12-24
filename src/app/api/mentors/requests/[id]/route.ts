import { answerMentorRequest } from '@/server/mentors/requests'
import { memberRoute, readJson, respond } from '@/server/mentors/http'

/** The mentor accepts or declines, or the requester withdraws. Body: { action: 'accept' | 'decline' | 'withdraw', note? }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return memberRoute(async () => {
    const { id } = await params
    const body = (await readJson(request)) as { action?: unknown; note?: unknown } | null
    return respond(await answerMentorRequest(id, body?.action, body?.note))
  })
}
