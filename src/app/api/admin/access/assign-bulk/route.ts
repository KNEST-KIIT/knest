import { handleAccessWrite } from '@/server/access/http'
import { assignAccessBulk } from '@/server/access/service'

export async function POST(request: Request) {
  return handleAccessWrite(request, (body) => {
    const levelId = body.levelId === null || body.levelId === '' ? null : typeof body.levelId === 'string' ? body.levelId : undefined
    if (levelId === undefined) return Promise.resolve({ ok: false as const, error: 'Choose an access type.' })
    return assignAccessBulk(body.userIds, levelId, body.reason)
  })
}
