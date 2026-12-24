import { NextResponse } from 'next/server'
import { communityRoute, cursorParam } from '@/server/community/http'
import { listReports, parseReportStatus, reportCounts } from '@/server/community/moderation'

/** The moderation queue. Staff with the moderation area only. */
export async function GET(request: Request) {
  return communityRoute(async () => {
    const status = parseReportStatus(new URL(request.url).searchParams.get('status') ?? 'open')
    if (!status) return NextResponse.json({ error: 'Choose open, actioned or dismissed.', code: 'invalid' }, { status: 400 })
    const [list, counts] = await Promise.all([listReports(status, cursorParam(request, 'before')), reportCounts()])
    return NextResponse.json({ ok: true, ...list, counts }, { headers: { 'cache-control': 'no-store' } })
  }, 'staffAction')
}
