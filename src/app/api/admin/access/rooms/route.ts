import { handleAccessWrite } from '@/server/access/http'
import { createRoom } from '@/server/access/service'

export async function POST(request: Request) {
  return handleAccessWrite(request, (body) => createRoom({ name: body.name, description: body.description }), 201)
}
