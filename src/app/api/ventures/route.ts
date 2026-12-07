import { handleStaffWrite } from '@/server/http/staff-write'
import { createVenture } from '@/server/ventures/service'

/** A signed-in person creates one of their own ventures, as a draft. */
export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => createVenture(body), { status: 201, limit: 'memberAction' })
}
