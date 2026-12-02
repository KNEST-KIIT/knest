import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { userPhotos } from '@/db/schema'
import { getSessionUser } from '@/server/auth/guards'
import { limitByUser } from '@/server/security/route-limits'
import { MAX_PHOTO_UPLOAD_BYTES, preparePhoto } from '@/server/profile/photo'

/** Boundaries and field headers around the file inside a multipart body. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024

/** The signed-in member's own photo. Private: it is never served to anyone else. */
export async function GET() {
  const session = await getSessionUser()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const row = await db.query.userPhotos.findFirst({ where: eq(userPhotos.userId, session.id) })
  if (!row) return new NextResponse(null, { status: 404 })

  return new NextResponse(new Uint8Array(row.bytes), {
    headers: {
      'Content-Type': row.contentType,
      'Cache-Control': 'private, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function POST(request: Request) {
  const limited = await limitByUser('profileUpdate')
  if (limited) return limited

  const session = await getSessionUser()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Nothing is buffered until the size is known to be one we accept.
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_PHOTO_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES) {
    return NextResponse.json({ error: 'That photo is over 8 MB. Try a smaller one.' }, { status: 413 })
  }
  const form = await request.formData().catch(() => null)
  const file = form?.get('photo')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a photo to upload.' }, { status: 400 })
  if (file.size > MAX_PHOTO_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'That photo is over 8 MB. Try a smaller one.' }, { status: 413 })
  }

  const result = await preparePhoto(Buffer.from(await file.arrayBuffer()))
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 })

  const now = new Date()
  await db
    .insert(userPhotos)
    .values({ userId: session.id, contentType: 'image/webp', bytes: result.bytes, byteSize: result.bytes.length, updatedAt: now })
    .onConflictDoUpdate({
      target: userPhotos.userId,
      set: { contentType: 'image/webp', bytes: result.bytes, byteSize: result.bytes.length, updatedAt: now },
    })

  return NextResponse.json({ ok: true, version: now.getTime() })
}

export async function DELETE() {
  const limited = await limitByUser('profileUpdate')
  if (limited) return limited

  const session = await getSessionUser()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await db.delete(userPhotos).where(eq(userPhotos.userId, session.id))
  return NextResponse.json({ ok: true })
}
