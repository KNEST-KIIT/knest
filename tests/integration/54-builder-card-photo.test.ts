import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { BASE, closeDb, createUser, db, login, uniqueIp, type Session } from '../support/helpers'

/**
 * The Builder Card profile photo: who may upload, what is kept, who may read it, and that removing a member's
 * data removes the photo. Against the production build.
 */

const stamp = Date.now()
let member: Session
let other: Session
let memberId: string

async function picture(width: number, height: number, format: 'png' | 'jpeg' = 'png') {
  const image = sharp({ create: { width, height, channels: 3, background: { r: 120, g: 40, b: 50 } } })
  return format === 'png' ? image.png().toBuffer() : image.jpeg().toBuffer()
}

const upload = (session: Session | null, body: Buffer, name = 'me.png', type = 'image/png') => {
  const form = new FormData()
  form.append('photo', new File([new Uint8Array(body)], name, { type }))
  return fetch(`${BASE()}/api/profile/photo`, {
    method: 'POST',
    headers: { 'x-forwarded-for': uniqueIp(), ...(session ? { cookie: session.cookie } : {}) },
    body: form,
  })
}
const read = (session: Session | null) =>
  fetch(`${BASE()}/api/profile/photo`, { headers: { 'x-forwarded-for': uniqueIp(), ...(session ? { cookie: session.cookie } : {}) } })

beforeAll(async () => {
  const a = `card-a-${stamp}@card.test`
  const b = `card-b-${stamp}@card.test`
  memberId = await createUser({ email: a, platformRole: 'student' })
  await createUser({ email: b, platformRole: 'student' })
  member = (await login(a))!
  other = (await login(b))!
})
afterAll(closeDb)

describe('profile photo', () => {
  it('needs a signed-in member for every method', async () => {
    expect((await upload(null, await picture(400, 400))).status).toBe(401)
    expect((await read(null)).status).toBe(401)
    expect((await fetch(`${BASE()}/api/profile/photo`, { method: 'DELETE', headers: { 'x-forwarded-for': uniqueIp() } })).status).toBe(401)
  })

  it('has no photo until one is uploaded', async () => {
    expect((await read(member)).status).toBe(404)
  })

  it('re-encodes an upload to a 640 px square WebP, whatever the file was', async () => {
    const res = await upload(member, await picture(1200, 800, 'jpeg'), 'holiday.jpg', 'image/jpeg')
    expect(res.status).toBe(200)
    const stored = await read(member)
    expect(stored.status).toBe(200)
    expect(stored.headers.get('content-type')).toBe('image/webp')
    expect(stored.headers.get('cache-control')).toContain('private')
    const meta = await sharp(Buffer.from(await stored.arrayBuffer())).metadata()
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 640, 640])
  })

  it('keeps one photo per member, and never shows it to anyone else', async () => {
    expect((await upload(member, await picture(500, 500))).status).toBe(200)
    expect((await db().query('select count(*)::int as n from app.user_photos where user_id = $1', [memberId])).rows[0].n).toBe(1)
    expect((await read(other)).status).toBe(404)
  })

  it('judges the bytes, not the file name or declared type', async () => {
    const notAnImage = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')
    expect((await upload(member, notAnImage, 'me.png', 'image/png')).status).toBe(422)
    expect((await upload(member, Buffer.from('%PDF-1.4 not a photo'), 'me.jpg', 'image/jpeg')).status).toBe(422)
  })

  it('refuses a photo that is too small to print', async () => {
    const res = await upload(member, await picture(120, 120))
    expect(res.status).toBe(422)
    expect(((await res.json()) as { error: string }).error).toMatch(/too small/)
  })

  it('refuses a request with no photo in it', async () => {
    const res = await fetch(`${BASE()}/api/profile/photo`, { method: 'POST', headers: { 'x-forwarded-for': uniqueIp(), cookie: member.cookie }, body: new FormData() })
    expect(res.status).toBe(400)
  })

  it('is removed on request, and when the account is deleted', async () => {
    expect((await fetch(`${BASE()}/api/profile/photo`, { method: 'DELETE', headers: { 'x-forwarded-for': uniqueIp(), cookie: member.cookie } })).status).toBe(200)
    expect((await read(member)).status).toBe(404)

    expect((await upload(member, await picture(500, 500))).status).toBe(200)
    await db().query('delete from app.users where id = $1', [memberId])
    expect((await db().query('select 1 from app.user_photos where user_id = $1', [memberId])).rowCount).toBe(0)
  })
})
