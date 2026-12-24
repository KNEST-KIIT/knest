import { NextResponse } from 'next/server'
import { getSessionUser } from '@/server/auth/guards'
import { searchStaff } from '@/server/admin/search'
import { unexpectedError } from '@/server/http/errors'
import { limitByUser } from '@/server/security/route-limits'

/** Staff-wide search. Results are limited to the screens the signed-in role may open. */
export async function GET(request: Request) {
  const session = await getSessionUser()
  if (!session?.staffRole) return NextResponse.json({ error: 'Not permitted.' }, { status: 403 })
  const limited = await limitByUser('staffAction')
  if (limited) return limited
  const q = new URL(request.url).searchParams.get('q') ?? ''
  try {
    return NextResponse.json(await searchStaff(session.staffRole, q), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return unexpectedError(error)
  }
}
