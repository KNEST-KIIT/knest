import { communityRoute, readJson, respond } from '@/server/community/http'
import { setReaction } from '@/server/community/service'

/** Adds one of the signed-in member's reactions. Repeating it changes nothing. */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    const body = (await readJson(request)) as { kind?: unknown } | null
    return respond(await setReaction(id, body?.kind, true))
  })
}

/** Removes one of the signed-in member's reactions: `?kind=helpful`. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await setReaction(id, new URL(request.url).searchParams.get('kind'), false))
  })
}
