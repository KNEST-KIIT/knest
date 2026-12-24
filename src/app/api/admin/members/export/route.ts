import { NextResponse } from 'next/server'
import { csvHeaders, toCsvStream } from '@/lib/csv'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { exportMembers, parseMemberFilters } from '@/server/members/queries'
import { limitByUser } from '@/server/security/route-limits'

/** The members list, under the screen's filters, as a spreadsheet. Super admin only; every export is written to the audit trail. */
export async function GET(request: Request) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  try {
    const params = Object.fromEntries(new URL(request.url).searchParams.entries())
    const rows = await exportMembers(parseMemberFilters(params))
    const stream = toCsvStream(
      ['Name', 'Email', 'Role', 'Staff role', 'Stage', 'School', 'Email verified', 'Active', 'Joined', 'Last active'],
      rows,
      (m) => [m.name, m.email, m.platformRole, m.staffRole, m.journeyStage, m.school, m.emailVerified ? 'yes' : 'no', m.isActive ? 'yes' : 'no', m.createdAt, m.lastActiveAt],
    )
    return new NextResponse(stream, { headers: csvHeaders(`members-${new Date().toISOString().slice(0, 10)}.csv`) })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
