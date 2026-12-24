import { sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/db/client'
import { formatErrorForLog, logError } from '@/server/log'

/** Liveness for the host and alarms: answers only whether the app can reach its database. No details. */
export const dynamic = 'force-dynamic'

export async function GET() {
  const headers = { 'cache-control': 'no-store' }
  try {
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('health_db_timeout')), 3_000)),
    ])
    return NextResponse.json({ status: 'ok' }, { headers })
  } catch (error) {
    logError('health_check_failed', { reason: formatErrorForLog(error) })
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers })
  }
}
