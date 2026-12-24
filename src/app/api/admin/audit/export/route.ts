import { NextResponse } from 'next/server'
import { csvHeaders, toCsvStream } from '@/lib/csv'
import { exportAuditLogs, parseDateOnly } from '@/server/audit/queries'
import { summariseSnapshot } from '@/server/audit/snapshot'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** The audit trail under the screen's filters, as a spreadsheet. Super admin only; the export is itself recorded. */
export async function GET(request: Request) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  try {
    const q = new URL(request.url).searchParams
    const text = (key: string) => q.get(key)?.slice(0, 100) || undefined
    const rows = await exportAuditLogs({
      action: text('action'),
      entityType: text('entity'),
      actorId: text('actor'),
      from: parseDateOnly(q.get('from') ?? undefined) ?? undefined,
      to: parseDateOnly(q.get('to') ?? undefined) ?? undefined,
    })
    const stream = toCsvStream(
      ['When', 'Who', 'Email', 'Action', 'Record type', 'Record', 'Before', 'After'],
      rows,
      (r) => [r.createdAt, r.actorName, r.actorEmail, r.action, r.entityType, r.entityId, summariseSnapshot(r.before, 2000), summariseSnapshot(r.after, 2000)],
    )
    return new NextResponse(stream, { headers: csvHeaders(`audit-trail-${new Date().toISOString().slice(0, 10)}.csv`) })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
