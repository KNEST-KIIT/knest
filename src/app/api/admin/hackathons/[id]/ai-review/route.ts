import { handleStaffWrite } from '@/server/http/staff-write'
import { reviewUnreviewed } from '@/server/hackathons/ai'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, () => reviewUnreviewed(id), { limit: 'staffInvite' })
}
