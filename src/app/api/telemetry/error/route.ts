import { NextResponse } from 'next/server'
import { z } from 'zod'
import { logError } from '@/server/log'
import { clientIpFromHeaders } from '@/server/security/client-ip'
import { checkRateLimit, RATE_LIMITS } from '@/server/security/rate-limit'

const telemetrySchema = z.object({
  digest: z.string().max(120).optional(),
  pathname: z.string().max(200).optional(),
  name: z.string().max(80).optional(),
})

/** Non-PII error digest collector invoked by route-error boundaries. */
export async function POST(request: Request) {
  try {
    const ip = clientIpFromHeaders((name) => request.headers.get(name), process.env)
    const allowed = await checkRateLimit(`telemetry-err:${ip}`, RATE_LIMITS.search)
    if (!allowed) return NextResponse.json({ ok: false }, { status: 429 })

    const raw = await request.json().catch(() => null)
    const parsed = telemetrySchema.safeParse(raw)
    if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 })

    logError('client_boundary_error', {
      digest: parsed.data.digest ?? 'none',
      pathname: parsed.data.pathname ?? 'unknown',
      name: parsed.data.name ?? 'Error',
    })
    return NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
