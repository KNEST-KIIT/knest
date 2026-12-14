import { handleStaffWrite } from '@/server/http/staff-write'
import { previewAudience } from '@/server/notices/service'

export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => previewAudience({ audience: body.audience, audienceRef: body.audienceRef, audienceEmails: body.audienceEmails }))
}
