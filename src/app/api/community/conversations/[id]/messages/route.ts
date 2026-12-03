import { communityRoute, cursorParam, readJson, respond } from '@/server/community/http'
import { getThread, sendMessage } from '@/server/community/connections'

/** The thread. `?after=` is the cursor from the previous response: only newer messages come back (polling). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await getThread(id, cursorParam(request, 'after')))
  }, 'communityPoll')
}

/** Sends a message to an accepted, open conversation the caller is part of. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await sendMessage(id, await readJson(request)), 201)
  })
}
