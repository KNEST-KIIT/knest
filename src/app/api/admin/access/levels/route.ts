import { handleAccessWrite } from '@/server/access/http'
import { createLevel } from '@/server/access/service'

export async function POST(request: Request) {
  return handleAccessWrite(request, (body) => createLevel({ name: body.name, summary: body.summary, perks: body.perks, roomIds: body.roomIds }), 201)
}
