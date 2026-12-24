import { NextResponse } from 'next/server'
import { z } from 'zod'
import { labRoute, readJson, respond } from '@/server/labs/http'
import { decideBooking, type Decision } from '@/server/labs/service'

const uuidSchema = z.string().uuid()
const noteSchema = z.string().max(1000).optional()
const decisionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve'), assistantUserId: z.string().uuid().optional().nullable(), note: noteSchema }),
  z.object({ action: z.literal('reject'), note: z.string().max(1000).optional() }),
  z.object({
    action: z.literal('propose'),
    startsAt: z.string(),
    endsAt: z.string(),
    assistantUserId: z.string().uuid().optional().nullable(),
    note: noteSchema,
  }),
])

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return labRoute(async () => {
    const { id } = await params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })
    }
    const raw = await readJson(request)
    const parsed = decisionSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Choose approve, reject or propose.' }, { status: 400 })
    }
    const decision: Decision = parsed.data.action === 'approve'
      ? { action: 'approve', assistantUserId: parsed.data.assistantUserId ?? undefined, note: parsed.data.note }
      : parsed.data.action === 'propose'
        ? {
            action: 'propose',
            startsAt: parsed.data.startsAt,
            endsAt: parsed.data.endsAt,
            assistantUserId: parsed.data.assistantUserId ?? undefined,
            note: parsed.data.note,
          }
        : { action: 'reject', note: parsed.data.note ?? '' }
    return respond(await decideBooking(id, decision))
  })
}
