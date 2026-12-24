import { handleStaffWrite } from '@/server/http/staff-write'
import { moderateVenture } from '@/server/ventures/service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, (body) => moderateVenture(id, body.takeDown !== false, body.reason))
}
