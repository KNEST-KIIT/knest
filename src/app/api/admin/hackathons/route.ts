import { handleStaffWrite } from '@/server/http/staff-write'
import { saveHackathon } from '@/server/hackathons/console'

export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => saveHackathon(null, body), { status: 201 })
}
