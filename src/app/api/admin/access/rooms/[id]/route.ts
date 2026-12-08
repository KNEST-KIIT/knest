import { handleAccessWrite } from '@/server/access/http'
import { updateRoom } from '@/server/access/service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleAccessWrite(request, (body) => updateRoom(id, { name: body.name, description: body.description, isActive: body.isActive }))
}
