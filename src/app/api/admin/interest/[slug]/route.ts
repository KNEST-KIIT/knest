import { NextResponse } from 'next/server'
import { csvHeaders, toCsv } from '@/lib/csv'
import { UnauthorizedError } from '@/server/auth/guards'
import { exportProgramInterest, isValidProgramSlug } from '@/server/enquiries/notify'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** The people waiting on one program, as a spreadsheet. Program managers, content admins and super admins; audited. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const { slug } = await params
  try {
    if (!isValidProgramSlug(slug)) return NextResponse.json({ error: 'Unknown program.' }, { status: 404 })
    const people = await exportProgramInterest(slug)
    const csv = toCsv([['Name', 'Email', 'Asked on'], ...people.map((p) => [p.name, p.email, p.at])])
    return new NextResponse(csv, { headers: csvHeaders(`program-interest-${slug}.csv`) })
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Not permitted.' }, { status: error.status })
    return unexpectedError(error)
  }
}
