import { handleStaffWrite } from '@/server/http/staff-write'
import { deleteVenture, setVenturePublished, updateVenture } from '@/server/ventures/service'

/** One endpoint for what an owner does to their own venture: { action: 'update' | 'publish' | 'unpublish' | 'delete', ... }. Ownership is checked inside each. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return handleStaffWrite(
    request,
    async (body) => {
      switch (body.action) {
        case 'update':
          return updateVenture(id, body.venture)
        case 'publish':
          return setVenturePublished(id, true)
        case 'unpublish':
          return setVenturePublished(id, false)
        case 'delete':
          return deleteVenture(id)
        default:
          return { ok: false as const, error: 'That action is not known.' }
      }
    },
    { limit: 'memberAction' },
  )
}
