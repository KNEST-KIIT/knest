import { handleAccessWrite } from '@/server/access/http'
import { assignAccess } from '@/server/access/service'

export async function POST(request: Request) {
  return handleAccessWrite(request, (body) => {
    const levelId = body.levelId === null || body.levelId === '' ? null : typeof body.levelId === 'string' ? body.levelId : undefined
    if (typeof body.userId !== 'string' || levelId === undefined) return Promise.resolve({ ok: false as const, error: 'Choose a student and an access type.' })
    return assignAccess(body.userId, levelId, body.reason)
  })
}
