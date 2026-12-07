import { handleStaffWrite } from '@/server/http/staff-write'
import { createNoticeDraft } from '@/server/notices/service'

export async function POST(request: Request) {
  return handleStaffWrite(request, (body) => createNoticeDraft({ title: body.title, body: body.body, sendEmail: body.sendEmail, audience: body.audience, audienceRef: body.audienceRef, audienceEmails: body.audienceEmails }), { status: 201 })
}
