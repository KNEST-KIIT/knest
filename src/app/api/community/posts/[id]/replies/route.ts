import { communityRoute, readJson, respond } from '@/server/community/http'
import { createReply } from '@/server/community/service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await createReply(id, await readJson(request)), 201)
  }, 'communityManage')
}
