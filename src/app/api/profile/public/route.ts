import { handleStaffWrite } from '@/server/http/staff-write'
import { savePublicProfile } from '@/server/ventures/service'

/** A signed-in person saves their own public profile. Nothing is public until they publish it. */
export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => savePublicProfile(body), { limit: 'memberAction' })
}
