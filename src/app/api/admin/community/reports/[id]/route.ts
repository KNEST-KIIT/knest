import { NextResponse } from 'next/server'
import { communityRoute, readJson, respond } from '@/server/community/http'
import { getReport, moderateReport } from '@/server/community/moderation'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    const detail = await getReport(id)
    if (!detail) return NextResponse.json({ error: 'That report doesn’t exist.', code: 'not-found' }, { status: 404 })
    return NextResponse.json({ ok: true, ...detail }, { headers: { 'cache-control': 'no-store' } })
  }, 'staffAction')
}

/** One decision on an open report: hide, remove, warn, mute, suspend or dismiss, with a required reason. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return communityRoute(async () => {
    const { id } = await params
    return respond(await moderateReport(id, await readJson(request)))
  }, 'staffAction')
}
