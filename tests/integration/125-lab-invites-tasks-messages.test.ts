import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { istParts } from '../../src/server/labs/rules'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/** Labs, part two: staff added by email (with an invitation for people with no account), tasks, and reminders and warnings. */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@labs2.test`
let admin: Session
let head: Session
let assistant: Session
let outsider: Session
let lab: { id: string; slug: string; name: string }
const ids: Record<string, string> = {}

const api = (path: string, who: Session | null, body?: unknown) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), ...(who ? { cookie: who.cookie } : {}) },
    body: JSON.stringify(body ?? {}),
  })
const json = async (res: Response) => ({ status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> })
const manage = (who: Session | null, action: string, rest: Record<string, unknown> = {}) => api(`/api/labs/${lab.slug}/manage`, who, { action, ...rest })
const tokenOf = (link: string) => link.split('/invite/lab/')[1]!

async function member(tag: string) {
  const email = mail(tag)
  const id = await createUser({ email, platformRole: 'student' })
  await db().query('update app.users set email_verified = now(), onboarding_completed_at = now() where id = $1', [id])
  ids[tag] = id
  return email
}

beforeAll(async () => {
  await createUser({ email: mail('admin'), platformRole: 'other', staffRole: 'lab_admin' })
  admin = (await login(mail('admin')))!
  const created = await json(await api('/api/admin/labs', admin, { name: `Second lab ${stamp}`, department: 'Engineering', capacity: 4 }))
  lab = { id: created.body.id as string, slug: created.body.slug as string, name: `Second lab ${stamp}` }
  for (const tag of ['head', 'assistant', 'outsider']) await member(tag)
  expect((await json(await manage(admin, 'staff-add', { staff: { email: mail('head'), role: 'head' } }))).status).toBe(200)
  expect((await json(await manage(admin, 'staff-add', { staff: { email: mail('assistant'), role: 'assistant' } }))).status).toBe(200)
  head = (await login(mail('head')))!
  assistant = (await login(mail('assistant')))!
  outsider = (await login(mail('outsider')))!
})
afterAll(closeDb)

describe('lab staff by email', () => {
  it('adds someone with an account at once and tells them', async () => {
    const added = await db().query('select role from app.lab_staff where lab_id = $1 and user_id = $2', [lab.id, ids.head])
    expect(added.rows[0].role).toBe('head')
    const told = await db().query("select count(*)::int n from app.notifications where user_id = $1 and type = 'notice' and title = $2", [ids.head, `You were added to ${lab.name}`])
    expect(told.rows[0].n).toBe(1)
    const mailed = await db().query('select count(*)::int n from app.email_outbox where to_address = $1 and subject = $2', [mail('head'), `You were added to ${lab.name} on KNEST`])
    expect(mailed.rows[0].n).toBe(1)
  })

  it('invites someone with no account, who joins by the link, once, and only as that address', async () => {
    const email = mail('newbie')
    const invited = await json(await manage(head, 'staff-add', { staff: { email, role: 'assistant' } }))
    expect(invited.status).toBe(200)
    expect(invited.body.invited).toBe(true)
    const token = tokenOf(invited.body.link as string)
    expect((await db().query('select count(*)::int n from app.lab_staff_invites where lab_id = $1 and email = $2', [lab.id, email])).rows[0].n).toBe(1)
    expect((await db().query('select token_hash from app.lab_staff_invites where email = $1', [email])).rows[0].token_hash).not.toContain(token)
    // not on the staff yet, and a second open invitation is refused
    expect((await db().query('select count(*)::int n from app.lab_staff ls join app.users u on u.id = ls.user_id where u.email = $1', [email])).rows[0].n).toBe(0)
    expect((await manage(head, 'staff-add', { staff: { email, role: 'assistant' } })).status).toBeGreaterThanOrEqual(400)
    // a head cannot invite another head
    expect((await manage(head, 'staff-add', { staff: { email: mail('other'), role: 'head' } })).status).toBe(403)

    // the invitation page names the lab for a live link and says nothing for a made-up one
    const page = await get(`/invite/lab/${token}`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain(lab.name)
    expect(await (await get('/invite/lab/not-a-token')).text()).not.toContain(lab.name)

    // the person creates an account with that address; a stranger cannot use the link; a visitor cannot either
    await createUser({ email })
    const newbie = (await login(email))!
    expect((await api('/api/lab-invites/accept', outsider, { token })).status).toBe(400)
    expect((await api('/api/lab-invites/accept', null, { token })).status).toBe(401)
    const accepted = await json(await api('/api/lab-invites/accept', newbie, { token }))
    expect(accepted.status).toBe(200)
    expect(accepted.body).toMatchObject({ slug: lab.slug, role: 'assistant' })
    expect((await db().query('select count(*)::int n from app.lab_staff ls join app.users u on u.id = ls.user_id where u.email = $1 and ls.lab_id = $2', [email, lab.id])).rows[0].n).toBe(1)
    expect((await api('/api/lab-invites/accept', newbie, { token })).status).toBe(400)
    expect((await db().query("select count(*)::int n from app.audit_logs where action = 'lab_staff_added' and entity_id = $1 and after->>'viaInvite' is not null", [lab.id])).rows[0].n).toBeGreaterThanOrEqual(1)
  })

  it('lets a head resend and cancel an invitation; a resend kills the old link', async () => {
    const email = mail('later')
    const first = await json(await manage(head, 'staff-add', { staff: { email, role: 'assistant' } }))
    const oldToken = tokenOf(first.body.link as string)
    const inviteId = (await db().query('select id from app.lab_staff_invites where email = $1', [email])).rows[0].id as string
    const resent = await json(await manage(head, 'invite-resend', { inviteId }))
    expect(resent.status).toBe(200)
    const newToken = tokenOf(resent.body.link as string)
    expect(newToken).not.toBe(oldToken)
    await createUser({ email })
    const later = (await login(email))!
    expect((await api('/api/lab-invites/accept', later, { token: oldToken })).status).toBe(400)
    expect((await manage(head, 'invite-revoke', { inviteId })).status).toBe(200)
    expect((await api('/api/lab-invites/accept', later, { token: newToken })).status).toBe(400)
    expect((await manage(head, 'invite-resend', { inviteId })).status).toBeGreaterThanOrEqual(400)
  })
})

describe('lab tasks', () => {
  it('lets an administrator set tasks, staff finish their own, and records who and when', async () => {
    const forAssistant = await json(await manage(admin, 'task-add', { task: { title: 'Calibrate the printers', dueOn: istParts(new Date(stamp + 5 * 86_400_000)).date, assignedTo: ids.assistant } }))
    expect(forAssistant.status).toBe(200)
    const wholeLab = await json(await manage(admin, 'task-add', { task: { title: 'Tidy the bench', details: 'Before Friday' } }))
    const forHead = await json(await manage(admin, 'task-add', { task: { title: 'Order filament', assignedTo: ids.head } }))
    const a = forAssistant.body.id as string
    const w = wholeLab.body.id as string
    const h = forHead.body.id as string

    // an assistant finishes their own and the whole lab's, but not someone else's
    expect((await manage(assistant, 'task-done', { taskId: a })).status).toBe(200)
    expect((await manage(assistant, 'task-done', { taskId: w })).status).toBe(200)
    expect((await manage(assistant, 'task-done', { taskId: h })).status).toBe(403)
    const done = (await db().query('select done_by, done_at is not null as done from app.lab_tasks where id = $1', [a])).rows[0]
    expect(done).toEqual({ done_by: ids.assistant, done: true })
    // a head may finish any, and may reopen
    expect((await manage(head, 'task-done', { taskId: h })).status).toBe(200)
    expect((await manage(head, 'task-done', { taskId: h, done: false })).status).toBe(200)
    expect((await db().query('select done_at from app.lab_tasks where id = $1', [h])).rows[0].done_at).toBeNull()

    // only an administrator sets or removes tasks; outsiders cannot even see the lab
    expect((await manage(head, 'task-add', { task: { title: 'Not allowed' } })).status).toBe(403)
    expect((await manage(head, 'task-delete', { taskId: h })).status).toBe(403)
    expect((await manage(outsider, 'task-done', { taskId: a })).status).toBe(404)
    expect((await manage(admin, 'task-add', { task: { title: 'x' } })).status).toBe(400)
    expect((await manage(admin, 'task-add', { task: { title: 'Bad date', dueOn: '2026-13-45' } })).status).toBe(400)
    expect((await manage(admin, 'task-add', { task: { title: 'Wrong person', assignedTo: ids.outsider } })).status).toBe(400)
    expect((await manage(admin, 'task-delete', { taskId: w })).status).toBe(200)
    expect((await db().query('select count(*)::int n from app.lab_tasks where id = $1', [w])).rows[0].n).toBe(0)
  })

  it('flags a task that is past its date and not done, in words', async () => {
    const yesterday = istParts(new Date(Date.now() - 2 * 86_400_000)).date
    await manage(admin, 'task-add', { task: { title: 'Late task for the report', dueOn: yesterday } })
    const html = await (await get(`/dashboard/lab-staff/${lab.slug}`, head)).text()
    expect(html).toContain('Late task for the report')
    expect(html).toContain('Overdue')
    const adminList = await (await get('/admin/labs', admin)).text()
    expect(adminList).toContain('overdue')
  })
})

describe('reminders and warnings', () => {
  it('lets an administrator write to the lab’s staff, by notice and email, and keeps it on record', async () => {
    const sent = await json(await manage(admin, 'message-send', { message: { kind: 'warning', message: 'The workshop was left unlocked last night.' } }))
    expect(sent.status).toBe(200)
    expect(sent.body.recipients).toBeGreaterThanOrEqual(2)
    const title = `Warning for ${lab.name}`
    const notes = await db().query("select count(*)::int n from app.notifications where type = 'notice' and title = $1 and user_id = any($2)", [title, [ids.head, ids.assistant]])
    expect(notes.rows[0].n).toBe(2)
    const queued = await db().query('select count(*)::int n from app.email_outbox where subject = $1 and to_address = any($2)', [title, [mail('head'), mail('assistant')]])
    expect(queued.rows[0].n).toBe(2)
    expect((await db().query('select kind, recipient_count from app.lab_messages where lab_id = $1', [lab.id])).rows[0]).toMatchObject({ kind: 'warning' })
    const html = await (await get(`/dashboard/lab-staff/${lab.slug}`, assistant)).text()
    expect(html).toContain('The workshop was left unlocked last night.')
  })

  it('refuses anyone but an administrator, empty text, and a lab with nobody to send to', async () => {
    expect((await manage(head, 'message-send', { message: { kind: 'reminder', message: 'Please check the stock.' } })).status).toBe(403)
    expect((await manage(admin, 'message-send', { message: { kind: 'reminder', message: ' ' } })).status).toBe(400)
    expect((await manage(admin, 'message-send', { message: { kind: 'shout', message: 'Hello there' } })).status).toBe(400)
    const empty = await json(await api('/api/admin/labs', admin, { name: `Empty lab ${stamp}`, department: 'Engineering', capacity: 2 }))
    const res = await api(`/api/labs/${empty.body.slug as string}/manage`, admin, { action: 'message-send', message: { kind: 'reminder', message: 'Anyone there?' } })
    expect(res.status).toBe(409)
  })
})
