import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/** The staff hackathon console: create and edit, participants, submissions, judges, ranking, and the optional AI review settings. */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@hack.test`
let pm: Session
let boss: Session
let reviewer: Session
let hackId: string
let teamId: string
let submissionId: string
const ids: Record<string, string> = {}

const post = (path: string, who: Session | null, body: unknown = {}) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), ...(who ? { cookie: who.cookie } : {}) },
    body: JSON.stringify(body),
  })
const json = async (res: Response) => ({ status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> })

const RUBRIC = [
  { name: 'Impact', weight: 60, description: 'Does it matter?' },
  { name: 'Craft', weight: 40, description: 'Is it well made?' },
]
const base = (over: Record<string, unknown> = {}) => ({ slug: `hack-${stamp}`, title: `Founders Hack ${stamp}`, status: 'open', minTeamSize: 1, maxTeamSize: 4, allowSolo: true, judgingCriteria: RUBRIC, tracks: [{ name: 'Health', description: 'Health tech', prize: 'INR 50,000' }], ...over })

beforeAll(async () => {
  for (const [tag, staffRole] of [['pm', 'program_manager'], ['boss', 'super_admin'], ['rev', 'reviewer']] as const) await createUser({ email: mail(tag), platformRole: 'other', staffRole })
  for (const tag of ['leader', 'judge', 'plain']) {
    ids[tag] = await createUser({ email: mail(tag), platformRole: 'student' })
    await db().query("update app.users set name = $2, school = 'School of Engineering', onboarding_completed_at = now() where id = $1", [ids[tag], `Person ${tag}`])
  }
  pm = (await login(mail('pm')))!
  boss = (await login(mail('boss')))!
  reviewer = (await login(mail('rev')))!
})
afterAll(closeDb)

describe('creating and editing a hackathon', () => {
  it('creates one with a rubric that adds up, and refuses the ones that do not', async () => {
    const created = await json(await post('/api/admin/hackathons', pm, base()))
    expect(created.status).toBe(201)
    hackId = created.body.id as string
    const row = (await db().query('select slug, status, jsonb_array_length(judging_criteria) as c, organizer_id from app.hackathon_events where id = $1', [hackId])).rows[0]
    expect(row).toMatchObject({ slug: `hack-${stamp}`, status: 'open', c: 2 })
    // criteria and tracks were given ids by the server
    const stored = (await db().query('select judging_criteria, tracks from app.hackathon_events where id = $1', [hackId])).rows[0]
    expect(stored.judging_criteria.every((c: { id: string }) => c.id.startsWith('c-'))).toBe(true)
    expect(stored.tracks[0].id.startsWith('t-')).toBe(true)

    expect((await post('/api/admin/hackathons', pm, base({ slug: `bad-${stamp}`, judgingCriteria: [{ name: 'Only', weight: 50, description: '' }] }))).status).toBe(400)
    expect((await post('/api/admin/hackathons', pm, base({ slug: `bad2-${stamp}`, judgingCriteria: [{ name: 'A', weight: 150, description: '' }, { name: 'B', weight: -50, description: '' }] }))).status).toBe(400)
    expect((await post('/api/admin/hackathons', pm, base({ slug: 'Not A Slug' }))).status).toBe(400)
    expect((await post('/api/admin/hackathons', pm, base({ slug: `dup-${stamp}`, minTeamSize: 5, maxTeamSize: 2 }))).status).toBe(400)
    expect((await post('/api/admin/hackathons', pm, base({ slug: `dates-${stamp}`, registrationsOpenAt: '2027-02-01T10:00:00.000Z', registrationsCloseAt: '2027-01-01T10:00:00.000Z' }))).status).toBe(400)
    // the same address cannot be used twice
    expect((await post('/api/admin/hackathons', pm, base())).status).toBe(400)
  })

  it('keeps the chat webhook settings when the console saves, and does not let a used criterion be removed', async () => {
    await db().query("update app.hackathon_events set discord_webhook_url = 'enc1.keep.me.safe', telegram_chat_id = '123' where id = $1", [hackId])
    const stored = (await db().query('select judging_criteria from app.hackathon_events where id = $1', [hackId])).rows[0].judging_criteria as { id: string; name: string; weight: number; description: string }[]
    const edited = await post(`/api/admin/hackathons/${hackId}`, pm, base({ title: `Renamed ${stamp}`, judgingCriteria: stored }))
    expect(edited.status).toBe(200)
    const after = (await db().query('select title, discord_webhook_url, telegram_chat_id from app.hackathon_events where id = $1', [hackId])).rows[0]
    expect(after).toEqual({ title: `Renamed ${stamp}`, discord_webhook_url: 'enc1.keep.me.safe', telegram_chat_id: '123' })

    // a team, a submitted project and a judge's mark on the first criterion
    const team = await db().query("insert into app.hackathon_teams (id, hackathon_id, name, join_code, leader_id) values (gen_random_uuid()::text, $1, 'Team Rocket', 'ROCKET1', $2) returning id", [hackId, ids.leader])
    teamId = team.rows[0].id as string
    await db().query("insert into app.hackathon_team_members (id, team_id, hackathon_id, user_id, role) values (gen_random_uuid()::text, $1, $2, $3, 'leader')", [teamId, hackId, ids.leader])
    await db().query("insert into app.hackathon_registrations (id, hackathon_id, user_id, skills) values (gen_random_uuid()::text, $1, $2, '{rust,design}'), (gen_random_uuid()::text, $1, $3, '{}')", [hackId, ids.leader, ids.plain])
    const sub = await db().query("insert into app.hackathon_submissions (id, hackathon_id, team_id, hackathon_submission_status, project_title, tagline, description, repo_url, submitted_at) values (gen_random_uuid()::text, $1, $2, 'submitted', 'Rocket Fuel', 'Faster', 'A long description.', 'https://example.com/repo', now()) returning id", [hackId, teamId])
    submissionId = sub.rows[0].id as string
    await db().query('insert into app.hackathon_scores (id, submission_id, judge_user_id, hackathon_id, criterion_id, score) values (gen_random_uuid()::text, $1, $2, $3, $4, 7)', [submissionId, ids.judge, hackId, stored[0]!.id])

    const dropped = await json(await post(`/api/admin/hackathons/${hackId}`, pm, base({ title: `Renamed ${stamp}`, judgingCriteria: [{ ...stored[1]!, weight: 100 }] })))
    expect(dropped.status).toBe(400)
    expect(String(dropped.body.error)).toContain('already marked')
    // re-weighting a marked criterion is fine
    expect((await post(`/api/admin/hackathons/${hackId}`, pm, base({ judgingCriteria: [{ ...stored[0]!, weight: 70 }, { ...stored[1]!, weight: 30 }] }))).status).toBe(200)
  })
})

describe('the console screens', () => {
  it('opens for a program manager and a super admin, and is a 404 for a reviewer', async () => {
    for (const path of ['/admin/hackathons', '/admin/hackathons/new', `/admin/hackathons/${hackId}`, `/admin/hackathons/${hackId}/edit`]) {
      for (const who of [pm, boss]) expect((await get(path, who)).status, path).toBe(200)
      expect((await get(path, reviewer)).status, path).toBe(404)
    }
    expect((await get('/admin/hackathons')).status).not.toBe(200)
  })

  it('shows participants with their details, and submissions with their links', async () => {
    const people = await (await get(`/admin/hackathons/${hackId}?tab=participants`, pm)).text()
    expect(people).toContain('Person leader')
    expect(people).toContain(mail('leader'))
    expect(people).toContain('Team Rocket')
    const subs = await (await get(`/admin/hackathons/${hackId}?tab=submissions`, pm)).text()
    expect(subs).toContain('Rocket Fuel')
    expect(subs).toContain('https://example.com/repo')
    const judging = await (await get(`/admin/hackathons/${hackId}?tab=judging`, pm)).text()
    expect(judging).toContain('Rocket Fuel')
    expect(judging).toContain('Ranking')
  })
})

describe('judges and disqualification', () => {
  it('assigns a judge by email, refuses unknown people, and lets the judge be removed', async () => {
    expect((await post(`/api/admin/hackathons/${hackId}/judges`, pm, { email: `nobody-${stamp}@hack.test` })).status).toBe(400)
    const ok = await json(await post(`/api/admin/hackathons/${hackId}/judges`, pm, { email: mail('judge').toUpperCase() }))
    expect(ok.status).toBe(200)
    expect(ok.body.assigned).toBe(1)
    expect((await db().query('select count(*)::int n from app.hackathon_judge_assignments where hackathon_id = $1 and judge_user_id = $2', [hackId, ids.judge])).rows[0].n).toBe(1)
    // assigning again changes nothing
    await post(`/api/admin/hackathons/${hackId}/judges`, pm, { email: mail('judge') })
    expect((await db().query('select count(*)::int n from app.hackathon_judge_assignments where hackathon_id = $1', [hackId])).rows[0].n).toBe(1)
    expect((await post(`/api/admin/hackathons/${hackId}/judges/remove`, pm, { judgeUserId: ids.judge })).status).toBe(200)
    expect((await post(`/api/admin/hackathons/${hackId}/judges/remove`, pm, { judgeUserId: ids.judge })).status).toBe(400)
  })

  it('disqualifies with a reason, reinstates, and records both', async () => {
    expect((await post(`/api/admin/hackathons/submissions/${submissionId}/disqualify`, pm, { disqualified: true })).status).toBe(400)
    expect((await post(`/api/admin/hackathons/submissions/${submissionId}/disqualify`, pm, { disqualified: true, reason: 'Used a banned library' })).status).toBe(200)
    expect((await db().query('select hackathon_submission_status s from app.hackathon_submissions where id = $1', [submissionId])).rows[0].s).toBe('disqualified')
    expect((await post(`/api/admin/hackathons/submissions/${submissionId}/disqualify`, pm, { disqualified: false })).status).toBe(200)
    expect((await db().query('select hackathon_submission_status s from app.hackathon_submissions where id = $1', [submissionId])).rows[0].s).toBe('submitted')
    const trail = await db().query("select action from app.audit_logs where entity_id = $1 and action like 'hackathon_submission_%' order by created_at", [hackId])
    expect(trail.rows.map((r) => r.action)).toEqual(['hackathon_submission_disqualified', 'hackathon_submission_reinstated'])
  })

  it('refuses a reviewer on every write', async () => {
    for (const [path, body] of [['/api/admin/hackathons', base({ slug: `rev-${stamp}` })], [`/api/admin/hackathons/${hackId}/judges`, { email: mail('judge') }], [`/api/admin/hackathons/submissions/${submissionId}/disqualify`, { reason: 'No' }]] as const) {
      expect([401, 403, 404], path).toContain((await post(path, reviewer, body)).status)
    }
  })
})

describe('AI review settings', () => {
  it('is for super admins only, never shows the key, and refuses a malformed one', async () => {
    expect([401, 403, 404]).toContain((await post('/api/admin/settings/ai', pm, { enabled: false, model: 'claude-sonnet-5-5' })).status)
    expect((await post('/api/admin/settings/ai', boss, { enabled: true, model: 'claude-sonnet-5-5' })).status).toBe(400) // no key yet
    expect((await post('/api/admin/settings/ai', boss, { enabled: false, model: 'claude-sonnet-5-5', apiKey: 'not-a-key' })).status).toBe(400)
    expect((await post('/api/admin/settings/ai', boss, { enabled: false, model: 'gpt-4' })).status).toBe(400)

    const key = `sk-ant-test-${stamp}-ABCD1234`
    expect((await post('/api/admin/settings/ai', boss, { enabled: true, model: 'claude-sonnet-5-5', apiKey: key })).status).toBe(200)
    const row = (await db().query("select enabled, model, key_hint, api_key_cipher from app.ai_settings where id = 'default'")).rows[0]
    expect(row).toMatchObject({ enabled: true, model: 'claude-sonnet-5-5', key_hint: '1234' })
    expect(row.api_key_cipher).toMatch(/^enc1\./)
    expect(row.api_key_cipher).not.toContain(key)

    const page = await (await get('/admin/settings', boss)).text()
    expect(page).toContain('ending 1234')
    expect(page).not.toContain(key)
    expect((await get('/admin/settings', pm)).status).toBe(404)
    // the audit row names what changed and never the key
    const audit = await db().query("select after from app.audit_logs where action = 'ai_settings_updated' order by created_at desc limit 1")
    expect(JSON.stringify(audit.rows[0].after)).not.toContain('sk-ant')
    expect(audit.rows[0].after).toMatchObject({ enabled: true, keySet: true, keyChanged: true })

    // saving again without a key keeps the saved one
    expect((await post('/api/admin/settings/ai', boss, { enabled: true, model: 'claude-sonnet-5-5' })).status).toBe(200)
    expect((await db().query("select key_hint from app.ai_settings where id = 'default'")).rows[0].key_hint).toBe('1234')
  })

  it('does not review when AI is off, and writes nothing when the provider refuses the key', async () => {
    await post('/api/admin/settings/ai', boss, { enabled: false, model: 'claude-sonnet-5-5' })
    const off = await json(await post(`/api/admin/hackathons/submissions/${submissionId}/ai-review`, pm))
    expect(off.status).toBe(400)
    expect(String(off.body.error)).toContain('off')

    // on, with a key the provider will not accept: the review fails cleanly and nothing is stored
    await post('/api/admin/settings/ai', boss, { enabled: true, model: 'claude-sonnet-5-5' })
    const refused = await json(await post(`/api/admin/hackathons/submissions/${submissionId}/ai-review`, pm))
    expect(refused.status).toBe(400)
    expect(String(refused.body.error)).not.toContain('sk-ant')
    expect((await db().query('select count(*)::int n from app.hackathon_ai_reviews where submission_id = $1', [submissionId])).rows[0].n).toBe(0)
    // a reviewer cannot ask for one at all
    expect([401, 403, 404]).toContain((await post(`/api/admin/hackathons/submissions/${submissionId}/ai-review`, reviewer)).status)
    await post('/api/admin/settings/ai', boss, { enabled: false, model: 'claude-sonnet-5-5' })
  })
})
