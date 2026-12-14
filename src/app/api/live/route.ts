import { NextResponse } from 'next/server'

/**
 * Liveness: is this process answering at all. It never touches the database, so a database blip cannot make a load
 * balancer pull the only healthy host out of rotation and take down pages that do not need the database.
 * /api/health stays the readiness check (it asks the database).
 */
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } })
}
