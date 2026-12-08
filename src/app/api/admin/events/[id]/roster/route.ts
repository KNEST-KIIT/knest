import { NextResponse } from 'next/server'
import { csvHeaders, toCsv } from '@/lib/csv'
import { UnauthorizedError } from '@/server/auth/guards'
import { exportRoster } from '@/server/events/roster'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** One event's roster as a spreadsheet. Staff with access to events; each download is audited. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const eventId = Number((await params).id)
  if (!Number.isInteger(eventId) || eventId < 1) return NextResponse.json({ error: 'Unknown event.' }, { status: 404 })
  try {
    const rows = await exportRoster(eventId)
    const csv = toCsv([
      ['Name', 'Email', 'School', 'Stage', 'Registered', 'Attended'],
      ...rows.map((r) => [r.name, r.email, r.school, r.stage, r.registeredAt, r.attended ? 'yes' : 'no']),
    ])
    return new NextResponse(csv, { headers: csvHeaders(`event-${eventId}-roster.csv`) })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
