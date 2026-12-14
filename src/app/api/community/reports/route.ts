import { communityRoute, readJson, respond } from '@/server/community/http'
import { createReport } from '@/server/community/service'

export async function POST(request: Request) {
  return communityRoute(async () => respond(await createReport(await readJson(request)), 201), 'communityManage')
}
