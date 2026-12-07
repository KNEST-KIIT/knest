import { handleStaffWrite } from '@/server/http/staff-write'
import { assignJudgeByEmail } from '@/server/hackathons/console'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(request, (body) => assignJudgeByEmail(id, body.email))
}
