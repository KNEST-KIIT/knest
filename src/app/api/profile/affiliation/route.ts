import { NextResponse } from 'next/server'
import { declareKiitAffiliation } from '@/server/members/affiliation'
import { memberRoute } from '@/server/mentors/http'
import { limitByUser } from '@/server/security/route-limits'

/** The signed-in member says they study or work at KIIT. No body needed. */
export async function POST() {
  return memberRoute(async () => {
    const limited = await limitByUser('memberAction')
    if (limited) return limited
    const result = await declareKiitAffiliation()
    return NextResponse.json(result, { headers: { 'cache-control': 'no-store' } })
  })
}
