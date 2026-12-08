import { handleAccessWrite } from '@/server/access/http'
import { updateLevel } from '@/server/access/service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleAccessWrite(request, (body) => updateLevel(id, { name: body.name, summary: body.summary, perks: body.perks, isActive: body.isActive, roomIds: body.roomIds }))
}
