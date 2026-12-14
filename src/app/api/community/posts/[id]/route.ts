import { communityRoute, cursorParam, readJson, respond } from '@/server/community/http'
import { deletePost, editPost, getThread } from '@/server/community/service'

/** One thread: the root post and a page of replies. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await getThread(id, cursorParam(request, 'after')))
  })
}

/** Edits the signed-in member's own post, within fifteen minutes. Anyone else's post answers 404. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await editPost(id, await readJson(request)))
  }, 'communityManage')
}

/** Deletes the signed-in member's own post. Anyone else's post answers 404. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await deletePost(id))
  }, 'communityManage')
}
