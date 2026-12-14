import { handleStaffWrite } from '@/server/http/staff-write'
import { sendNotice } from '@/server/notices/service'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, (body) => sendNotice(id, body.confirmedCount), { limit: 'staffInvite' })
}
