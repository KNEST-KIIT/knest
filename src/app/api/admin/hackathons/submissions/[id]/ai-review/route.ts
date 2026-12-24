import { handleStaffWrite } from '@/server/http/staff-write'
import { reviewSubmission } from '@/server/hackathons/ai'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, () => reviewSubmission(id), { limit: 'staffInvite' })
}
