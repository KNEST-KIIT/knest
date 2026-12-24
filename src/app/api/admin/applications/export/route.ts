import { NextResponse } from 'next/server'
import { csvHeaders, toCsvStream } from '@/lib/csv'
import { exportApplications } from '@/server/applications/review'
import { type ReviewFilterStatus } from '@/server/applications/review-constants'
import { UnauthorizedError } from '@/server/auth/guards'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

const STATUSES = ['submitted', 'under_review', 'shortlisted', 'interview', 'accepted', 'rejected', 'waitlisted', 'in_progress']

/**
 * The applications queue, under the same filters as the screen, as a spreadsheet. Program managers and super admins
 * only (a reviewer reads applications on screen); each export is written to the audit trail.
 */
export async function GET(request: Request) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  try {
    const q = new URL(request.url).searchParams
    const program = Number(q.get('program'))
    const status = q.get('status')
    const rows = await exportApplications({
      programId: Number.isInteger(program) && program > 0 ? program : undefined,
      status: status && STATUSES.includes(status) ? (status as ReviewFilterStatus) : undefined,
      q: q.get('q')?.slice(0, 200) || undefined,
    })
    const stream = toCsvStream(
      ['Name', 'Email', 'School', 'Graduation year', 'Stage', 'Program', 'Status', 'Submitted', 'Waiting days'],
      rows,
      (r) => [r.name, r.email, r.school, r.graduationYear, r.stage, r.program, r.status, r.submittedAt, r.waitingDays],
    )
    return new NextResponse(stream, { headers: csvHeaders(`applications-${new Date().toISOString().slice(0, 10)}.csv`) })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
