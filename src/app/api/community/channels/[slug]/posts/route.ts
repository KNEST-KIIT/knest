import { communityRoute, cursorParam, readJson, respond } from '@/server/community/http'
import { createPost, listPosts } from '@/server/community/service'

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return communityRoute(async () => {
    const { slug } = await params
    return respond(await listPosts(slug, cursorParam(request, 'before')))
  })
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  return communityRoute(async () => {
    const { slug } = await params
    return respond(await createPost(slug, await readJson(request)), 201)
  }, 'communityManage')
}
