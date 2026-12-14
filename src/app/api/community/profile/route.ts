import { NextResponse } from 'next/server'
import { communityRoute, readJson, respond } from '@/server/community/http'
import { getMyCard, saveMyCard } from '@/server/community/directory'

/** The signed-in member's own co-founder card. The member is always taken from the session. */
export async function GET() {
  return communityRoute(async () => respond(await getMyCard()))
}

export async function PUT(request: Request) {
  return communityRoute(async () => {
    const result = await saveMyCard(await readJson(request))
    if (!result.ok && 'field' in result) return NextResponse.json({ error: result.error, code: result.code, field: result.field }, { status: 400, headers: { 'cache-control': 'no-store' } })
    return respond(result)
  }, 'communityManage')
}
