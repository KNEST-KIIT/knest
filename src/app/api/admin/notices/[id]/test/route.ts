import { handleStaffWrite } from '@/server/http/staff-write'
import { sendNoticeTest } from '@/server/notices/service'

/** Emails the notice to the signed-in staff member only. Rate-limited like an invitation: it sends real mail. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, () => sendNoticeTest(id), { limit: 'staffInvite' })
}
