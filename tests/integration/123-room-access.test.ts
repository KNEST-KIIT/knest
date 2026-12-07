import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@rooms.test`
let labAdmin: Session
let superAdmin: Session
let reviewer: Session
let studentId: string
let teacherId: string

const post = (path: string, session: Session | null, body: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { ...(session ? { cookie: session.cookie } : {}), 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
    body: JSON.stringify(body),
  })
const idOf = async (res: Response) => ((await res.json()) as { id: string }).id

beforeAll(async () => {
  await createUser({ email: mail('lab'), platformRole: 'other', staffRole: 'lab_admin' })
  await createUser({ email: mail('boss'), platformRole: 'other', staffRole: 'super_admin' })
  await createUser({ email: mail('rev'), platformRole: 'other', staffRole: 'reviewer' })
  studentId = await createUser({ email: mail('student'), platformRole: 'student' })
  teacherId = await createUser({ email: mail('mentor'), platformRole: 'mentor' })
  labAdmin = (await login(mail('lab')))!
  superAdmin = (await login(mail('boss')))!
  reviewer = (await login(mail('rev')))!
})
afterAll(closeDb)

describe('room access, defined by the admin', () => {
  it('lets a lab admin create rooms and an access type, and rejects duplicates and bad input', async () => {
    const room = await post('/api/admin/access/rooms', labAdmin, { name: `  Prototyping   floor ${stamp} `, description: 'Benches and hand tools' })
    expect(room.status).toBe(201)
    const roomId = await idOf(room)
    // the name is tidied, and the same name in another case is refused
    expect((await db().query('select name from app.access_rooms where id = $1', [roomId])).rows[0].name).toBe(`Prototyping floor ${stamp}`)
    expect((await post('/api/admin/access/rooms', labAdmin, { name: `PROTOTYPING FLOOR ${stamp}` })).status).toBe(400)
    expect((await post('/api/admin/access/rooms', labAdmin, { name: 'x' })).status).toBe(400)

    const room2 = await idOf(await post('/api/admin/access/rooms', labAdmin, { name: `3D printing ${stamp}` }))
    const level = await post('/api/admin/access/levels', labAdmin, { name: `Workshop ${stamp}`, summary: 'Hands-on', roomIds: [roomId, room2] })
    expect(level.status).toBe(201)
    const levelId = await idOf(level)
    expect((await db().query('select count(*)::int n from app.access_level_rooms where level_id = $1', [levelId])).rows[0].n).toBe(2)

    // a room that does not exist cannot be put in a type
    expect((await post('/api/admin/access/levels', labAdmin, { name: `Ghost ${stamp}`, roomIds: ['no-such-room'] })).status).toBe(400)
    expect((await post('/api/admin/access/levels', labAdmin, { name: `Workshop ${stamp}` })).status).toBe(400)

    // editing replaces the room set, and each change is in the audit trail
    expect((await post(`/api/admin/access/levels/${levelId}`, labAdmin, { roomIds: [roomId] })).status).toBe(200)
    expect((await db().query('select count(*)::int n from app.access_level_rooms where level_id = $1', [levelId])).rows[0].n).toBe(1)
    const audit = await db().query("select action from app.audit_logs where entity_id = $1 order by created_at", [levelId])
    expect(audit.rows.map((r) => r.action)).toEqual(['access_type_created', 'access_type_updated'])
  })

  it('assigns, changes and clears a student’s access, only for students, with a reason on record', async () => {
    const roomId = await idOf(await post('/api/admin/access/rooms', labAdmin, { name: `Electronics ${stamp}` }))
    const levelA = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Basic ${stamp}`, roomIds: [roomId] }))
    const levelB = await idOf(await post('/api/admin/access/levels', superAdmin, { name: `Advanced ${stamp}`, roomIds: [roomId] }))

    expect((await post('/api/admin/access/assign', labAdmin, { userId: studentId, levelId: levelA, reason: 'Completed induction' })).status).toBe(200)
    expect((await db().query('select level_id from app.student_access where user_id = $1', [studentId])).rows[0].level_id).toBe(levelA)
    // moving to another type replaces the row; there is only ever one
    expect((await post('/api/admin/access/assign', superAdmin, { userId: studentId, levelId: levelB })).status).toBe(200)
    expect((await db().query('select count(*)::int n, max(level_id) l from app.student_access where user_id = $1', [studentId])).rows[0]).toEqual({ n: 1, l: levelB })

    // not a student, unknown type, and a switched-off type are all refused
    expect((await post('/api/admin/access/assign', labAdmin, { userId: teacherId, levelId: levelA })).status).toBe(400)
    expect((await post('/api/admin/access/assign', labAdmin, { userId: studentId, levelId: 'nope' })).status).toBe(400)
    expect((await post(`/api/admin/access/levels/${levelA}`, labAdmin, { isActive: false })).status).toBe(200)
    expect((await post('/api/admin/access/assign', labAdmin, { userId: studentId, levelId: levelA })).status).toBe(400)

    // clearing works and the reason is kept
    expect((await post('/api/admin/access/assign', labAdmin, { userId: studentId, levelId: null, reason: 'Left the program' })).status).toBe(200)
    expect((await db().query('select count(*)::int n from app.student_access where user_id = $1', [studentId])).rows[0].n).toBe(0)
    const trail = await db().query("select action, after from app.audit_logs where entity_id = $1 and action like 'student_access_%' order by created_at", [studentId])
    expect(trail.rows.map((r) => r.action)).toEqual(['student_access_set', 'student_access_set', 'student_access_removed'])
    expect(JSON.stringify(trail.rows[0].after)).toContain('Completed induction')
  })

  it('keeps a switched-off room on the types that hold it, and never deletes it', async () => {
    const roomId = await idOf(await post('/api/admin/access/rooms', labAdmin, { name: `Laser cutter ${stamp}` }))
    const levelId = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Laser ${stamp}`, roomIds: [roomId] }))
    expect((await post(`/api/admin/access/rooms/${roomId}`, labAdmin, { isActive: false })).status).toBe(200)
    const row = (await db().query('select is_active from app.access_rooms where id = $1', [roomId])).rows[0]
    expect(row.is_active).toBe(false)
    expect((await db().query('select count(*)::int n from app.access_level_rooms where level_id = $1', [levelId])).rows[0].n).toBe(1)
  })

  it('changes many students at once, skips accounts that are not students, and writes one audit row each', async () => {
    const levelId = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Bulk ${stamp}` }))
    const ids = [] as string[]
    for (let i = 0; i < 3; i++) ids.push(await createUser({ email: mail(`bulk${i}`), platformRole: 'student' }))
    const res = await post('/api/admin/access/assign-bulk', labAdmin, { userIds: [...ids, teacherId], levelId, reason: 'Cohort 7 induction' })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ changed: 3, skipped: 1 })
    expect((await db().query('select count(*)::int n from app.student_access where level_id = $1', [levelId])).rows[0].n).toBe(3)
    const audit = await db().query("select count(*)::int n from app.audit_logs where action = 'student_access_set' and entity_id = any($1)", [ids])
    expect(audit.rows[0].n).toBe(3)
    // running it again changes nobody and adds no rows
    expect(await (await post('/api/admin/access/assign-bulk', labAdmin, { userIds: ids, levelId })).json()).toMatchObject({ changed: 0, skipped: 0 })
    // clearing, limits and bad input
    expect(await (await post('/api/admin/access/assign-bulk', labAdmin, { userIds: ids, levelId: null })).json()).toMatchObject({ changed: 3 })
    expect((await post('/api/admin/access/assign-bulk', labAdmin, { userIds: [], levelId })).status).toBe(400)
    expect((await post('/api/admin/access/assign-bulk', labAdmin, { userIds: Array.from({ length: 101 }, (_, i) => `id-${i}`), levelId })).status).toBe(400)
    expect((await post(`/api/admin/access/levels/${levelId}`, labAdmin, { isActive: false })).status).toBe(200)
    expect((await post('/api/admin/access/assign-bulk', labAdmin, { userIds: ids, levelId })).status).toBe(400)
  })

  it('starts with the five named incubation rooms, and keeps perks tidy and audited', async () => {
    const seeded = await db().query("select name from app.access_levels where name in ('Ideation', 'Ignition', 'Liftoff', 'Propulsion', 'Momentum') order by sort_order")
    expect(seeded.rows.map((r) => r.name)).toEqual(['Ideation', 'Ignition', 'Liftoff', 'Propulsion', 'Momentum'])

    const id = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Perks ${stamp}`, perks: ' Free prototyping hours \n\nfree PROTOTYPING hours\n  Mentor office   hours  \n' }))
    expect((await db().query('select perks from app.access_levels where id = $1', [id])).rows[0].perks).toEqual(['Free prototyping hours', 'Mentor office hours'])
    // a list works too, and an edit replaces the set
    expect((await post(`/api/admin/access/levels/${id}`, labAdmin, { perks: ['Demo day slot', 'Cloud credits'] })).status).toBe(200)
    expect((await db().query('select perks from app.access_levels where id = $1', [id])).rows[0].perks).toEqual(['Demo day slot', 'Cloud credits'])
    // at most twenty, each cut to 120 characters
    const many = Array.from({ length: 30 }, (_, i) => `Perk number ${i}`)
    expect((await post(`/api/admin/access/levels/${id}`, labAdmin, { perks: many })).status).toBe(200)
    expect((await db().query('select cardinality(perks) n from app.access_levels where id = $1', [id])).rows[0].n).toBe(20)
    const audit = await db().query("select after from app.audit_logs where entity_id = $1 and action = 'access_type_updated' order by created_at desc limit 1", [id])
    expect(JSON.stringify(audit.rows[0].after)).toContain('Perk number 0')
  })

  it('shows a student their incubation room and its perks, and never one that is switched off', async () => {
    const email = mail('seesroom')
    const id = await createUser({ email, platformRole: 'student' })
    await db().query("update app.users set name = 'Sees Room', onboarding_completed_at = now(), journey_stage = 'idea' where id = $1", [id])
    const roomId = await idOf(await post('/api/admin/access/rooms', labAdmin, { name: `Studio ${stamp}` }))
    const levelId = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Liftoff plus ${stamp}`, perks: 'Weekly mentor slot', roomIds: [roomId] }))
    await post('/api/admin/access/assign', labAdmin, { userId: id, levelId })
    const session = (await login(email))!
    const html = await (await get('/dashboard', session)).text()
    expect(html).toContain('Your incubation room')
    expect(html).toContain(`Liftoff plus ${stamp}`)
    expect(html).toContain('Weekly mentor slot')
    expect(html).toContain(`Studio ${stamp}`)
    // switch the room off: the student no longer sees it
    await post(`/api/admin/access/levels/${levelId}`, labAdmin, { isActive: false })
    const after = await (await get('/dashboard', session)).text()
    expect(after).not.toContain('Weekly mentor slot')
  })

  it('is closed to roles without the area, members and visitors, on the screens and the API', async () => {
    const body = { name: `Blocked ${stamp}` }
    expect([401, 403, 404]).toContain((await post('/api/admin/access/rooms', reviewer, body)).status)
    expect([401, 403, 404]).toContain((await post('/api/admin/access/rooms', null, body)).status)
    expect((await db().query('select count(*)::int n from app.access_rooms where name = $1', [body.name])).rows[0].n).toBe(0)
    expect((await get('/admin/access', reviewer)).status).toBe(404)
    expect((await get('/admin/access/students', labAdmin)).status).toBe(200)
  })

  it('shows the access type on the student’s account page', async () => {
    const roomId = await idOf(await post('/api/admin/access/rooms', labAdmin, { name: `Wood shop ${stamp}` }))
    const levelId = await idOf(await post('/api/admin/access/levels', labAdmin, { name: `Carpentry ${stamp}`, roomIds: [roomId] }))
    await post('/api/admin/access/assign', labAdmin, { userId: studentId, levelId })
    const html = await (await get(`/admin/members/${studentId}`, superAdmin)).text()
    expect(html).toContain(`Carpentry ${stamp}`)
    expect(html).toContain(`Wood shop ${stamp}`)
  })
})
