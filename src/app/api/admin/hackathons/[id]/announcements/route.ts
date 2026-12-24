import { handleStaffWrite } from '@/server/http/staff-write'
import { createAndDispatchAnnouncement } from '@/server/hackathons/admin'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(
    request,
    (body) =>
      createAndDispatchAnnouncement(id, {
        title: typeof body.title === 'string' ? body.title : '',
        body: typeof body.body === 'string' ? body.body : '',
        type: (typeof body.type === 'string' ? body.type : 'info') as 'info' | 'success' | 'warning' | 'deadline' | 'winner',
        sendEmail: body.sendEmail === true,
      }),
    { status: 201 },
  )
}
