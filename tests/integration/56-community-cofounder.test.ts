import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * Community, co-founder matching: the member card, the filtered and ranked directory, intros, and messages between
 * accepted pairs. Route handlers are called in-process against the real database with only the session replaced
 * (the same approach as 55-community.test.ts).
 *
 * The database is shared with 55-community, whose members may still be listed, so every directory assertion is scoped
 * to this file's own members with a skill tag no one else has.
 */

vi.mock('server-only', () => ({}))

type Caller = { id: string; staffRole: string | null } | null
let current: Caller = null

vi.mock('@/server/auth/guards', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/server/auth/guards')>()
  const roles = await import('@/server/auth/roles')
  return {
    ...real,
    getSessionUser: async () => current,
    requireUserOrThrow: async () => {
      if (!current) throw new real.UnauthorizedError(401)
      return current
    },
    requireStaffOrThrow: async (area?: string) => {
      if (!current) throw new real.UnauthorizedError(401)
      if (!current.staffRole) throw new real.UnauthorizedError(403)
      if (area && !roles.canAccessArea(current.staffRole as never, area as never)) throw new real.UnauthorizedError(403)
      return current
    },
  }
})

const stamp = Date.now()
const TAG = `zq${stamp}`
const email = (tag: string) => `${tag}-${stamp}@cofounder.test`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response bodies are read loosely in assertions
type Json = Record<string, any>
type Routes = {
  join: typeof import('@/app/api/community/join/route')
  me: typeof import('@/app/api/community/me/route')
  profile: typeof import('@/app/api/community/profile/route')
  members: typeof import('@/app/api/community/members/route')
  intros: typeof import('@/app/api/community/intros/route')
  intro: typeof import('@/app/api/community/intros/[id]/route')
  conversations: typeof import('@/app/api/community/conversations/route')
  messages: typeof import('@/app/api/community/conversations/[id]/messages/route')
  reports: typeof import('@/app/api/community/reports/route')
  blocks: typeof import('@/app/api/community/blocks/[userId]/route')
  adminReports: typeof import('@/app/api/admin/community/reports/route')
  adminReport: typeof import('@/app/api/admin/community/reports/[id]/route')
}
let r: Routes
let anonymise: typeof import('@/server/members/anonymise')
let connections: typeof import('@/server/community/connections')

const ids: Record<string, string> = {}
const asUser = (tag: string | null, staffRole: string | null = null) => {
  current = tag ? { id: ids[tag]!, staffRole } : null
}
const req = (method: string, url = 'http://localhost/api/community/x', body?: unknown) =>
  new Request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const read = async (res: Response): Promise<Json> => (await res.json().catch(() => ({}))) as Json
const rows = async (sql: string, values: unknown[] = []) => (await pg().query(sql, values)).rows

/** A joined, established member with the card switched on, and optional skills, school and card fields. */
async function member(tag: string, opts: { skills?: string[]; school?: string; consent?: boolean; joinedDaysAgo?: number; areas?: string[]; commitment?: string; lookingFor?: string; building?: string; daysAgoOrder?: number } = {}) {
  ids[tag] = await createUser({ email: email(tag), platformRole: 'student', cost: 4 })
  asUser(tag)
  const res = await r.join.POST(req('POST', undefined, { confirm18: true, cardConsent: opts.consent !== false }))
  expect(res.status, `${tag} joins`).toBe(200)
  await pg().query(`update app.community_member_state set joined_at = now() - ($2 || ' days')::interval, building = $3, looking_for = $4, commitment = $5, areas = $6 where user_id = $1`, [
    ids[tag],
    String(opts.joinedDaysAgo ?? 30),
    opts.building ?? '',
    opts.lookingFor ?? '',
    opts.commitment ?? null,
    opts.areas ?? [],
  ])
  await pg().query(`update app.users set skills = $2, school = $3 where id = $1`, [ids[tag], opts.skills ?? [], opts.school ?? null])
}

async function directory(tag: string, query = '') {
  asUser(tag)
  const res = await r.members.GET(req('GET', `http://localhost/api/community/members?${query}`))
  return { res, json: await read(res) }
}
const mine = (cards: Json[]) => cards.filter((c) => Object.values(ids).includes(c.id))

async function sendIntro(from: string, to: string, note = 'I like what you are building and would like to talk.') {
  asUser(from)
  const res = await r.intros.POST(req('POST', undefined, { recipientId: ids[to], note }))
  return { res, json: await read(res) }
}
async function answer(tag: string, id: string, action: string) {
  asUser(tag)
  const res = await r.intro.PATCH(req('PATCH', undefined, { action }), params({ id }))
  return { res, json: await read(res) }
}
async function connect(a: string, b: string) {
  const sent = await sendIntro(a, b)
  expect(sent.res.status, `${a} -> ${b}`).toBe(201)
  expect((await answer(b, sent.json.id, 'accept')).res.status).toBe(200)
  return sent.json.id as string
}
async function say(tag: string, connId: string, body: string) {
  asUser(tag)
  const res = await r.messages.POST(req('POST', undefined, { body }), params({ id: connId }))
  return { res, json: await read(res) }
}
async function thread(tag: string, connId: string, after?: string) {
  asUser(tag)
  const res = await r.messages.GET(req('GET', `http://localhost/x${after ? `?after=${after}` : ''}`), params({ id: connId }))
  return { res, json: await read(res) }
}
async function inbox(tag: string) {
  asUser(tag)
  const res = await r.conversations.GET()
  return { res, json: await read(res) }
}

beforeAll(async () => {
  process.env.FEATURE_COMMUNITY = 'true'
  r = {
    join: await import('@/app/api/community/join/route'),
    me: await import('@/app/api/community/me/route'),
    profile: await import('@/app/api/community/profile/route'),
    members: await import('@/app/api/community/members/route'),
    intros: await import('@/app/api/community/intros/route'),
    intro: await import('@/app/api/community/intros/[id]/route'),
    conversations: await import('@/app/api/community/conversations/route'),
    messages: await import('@/app/api/community/conversations/[id]/messages/route'),
    reports: await import('@/app/api/community/reports/route'),
    blocks: await import('@/app/api/community/blocks/[userId]/route'),
    adminReports: await import('@/app/api/admin/community/reports/route'),
    adminReport: await import('@/app/api/admin/community/reports/[id]/route'),
  }
  anonymise = await import('@/server/members/anonymise')
  connections = await import('@/server/community/connections')

  ids.mod = await createUser({ email: email('mod'), staffRole: 'content_admin', cost: 4 })
  ids.root = await createUser({ email: email('root'), staffRole: 'super_admin', cost: 4 })
  ids.stranger = await createUser({ email: email('stranger'), cost: 4 })
})

afterAll(async () => {
  delete process.env.FEATURE_COMMUNITY
  await closeDb()
})

describe('the co-founder card', () => {
  beforeAll(async () => {
    await member('ada', { skills: [TAG, 'python'], school: 'KIIT University', areas: ['fintech'] })
  })

  it('needs a joined member', async () => {
    asUser(null)
    expect((await r.profile.GET()).status).toBe(401)
    asUser('stranger')
    const res = await r.profile.PUT(req('PUT', undefined, { building: 'x' }))
    expect(res.status).toBe(403)
    expect((await read(res)).code).toBe('not-joined')
  })

  it('saves, normalises and reads back the four fields', async () => {
    asUser('ada')
    const res = await r.profile.PUT(req('PUT', undefined, { building: '  A claims tool for clinics  ', lookingFor: 'A technical co-founder who has shipped', commitment: 'full_time', areas: ['Health Tech', 'health tech', 'AI '] }))
    expect(res.status).toBe(200)
    expect((await read(res)).card).toEqual({ building: 'A claims tool for clinics', lookingFor: 'A technical co-founder who has shipped', commitment: 'full_time', areas: ['health tech', 'ai'] })
    const got = await read(await r.profile.GET())
    expect(got.card).toMatchObject({ building: 'A claims tool for clinics', commitment: 'full_time', areas: ['health tech', 'ai'], consent: true, school: 'KIIT University' })
    const [row] = await rows(`select building, looking_for, commitment, areas from app.community_member_state where user_id = $1`, [ids.ada])
    expect(row).toMatchObject({ building: 'A claims tool for clinics', commitment: 'full_time', areas: ['health tech', 'ai'] })
  })

  it('names the field that is wrong, and stores nothing', async () => {
    asUser('ada')
    for (const [body, field] of [
      [{ commitment: 'forever' }, 'commitment'],
      [{ building: 'See https://example.com' }, 'building'],
      [{ lookingFor: 'x'.repeat(401) }, 'lookingFor'],
      [{ areas: ['a', 'bb'] }, 'areas'],
      [{ areas: ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg'] }, 'areas'],
    ] as const) {
      const res = await r.profile.PUT(req('PUT', undefined, body))
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect((await read(res)).field).toBe(field)
    }
    const [row] = await rows(`select building, commitment from app.community_member_state where user_id = $1`, [ids.ada])
    expect(row).toMatchObject({ building: 'A claims tool for clinics', commitment: 'full_time' })
  })

  it('shows on the directory card, without an email', async () => {
    await member('viewer0', {})
    const { json } = await directory('viewer0', `skill=${TAG}`)
    const card = json.members.find((c: Json) => c.id === ids.ada)
    expect(card).toMatchObject({ building: 'A claims tool for clinics', lookingFor: 'A technical co-founder who has shipped', commitment: 'full_time', areas: ['health tech', 'ai'], school: 'KIIT University' })
    expect(JSON.stringify(json)).not.toContain('@cofounder.test')
  })

  it('answers 404 on every new route while the flag is off', async () => {
    const saved = process.env.FEATURE_COMMUNITY
    try {
      process.env.FEATURE_COMMUNITY = 'false'
      asUser('ada')
      expect((await r.profile.GET()).status).toBe(404)
      expect((await r.intros.GET()).status).toBe(404)
      expect((await r.conversations.GET()).status).toBe(404)
      expect((await r.intros.POST(req('POST', undefined, {}))).status).toBe(404)
      expect((await r.messages.GET(req('GET'), params({ id: 'x' }))).status).toBe(404)
    } finally {
      process.env.FEATURE_COMMUNITY = saved
    }
  })
})

describe('the directory: filters, ranking, recommendations and privacy', () => {
  beforeAll(async () => {
    // Viewer: python + fintech. Shares two tags with p2, one with p3, none with p4. p4 is the newest.
    await member('viewer', { skills: [TAG, 'python'], areas: ['fintech'], building: 'Payments for farmers' })
    await member('p2', { skills: [TAG, 'python', 'sql'], school: 'IIT Bombay', areas: ['fintech'], commitment: 'full_time', lookingFor: 'Someone to own growth and sales', joinedDaysAgo: 20 })
    await member('p3', { skills: [TAG, 'python'], school: 'KIIT University', commitment: 'part_time', lookingFor: 'A designer who codes', joinedDaysAgo: 10 })
    await member('p4', { skills: [TAG, 'design'], school: 'IIIT Delhi', commitment: 'exploring', lookingFor: '100% remote, 50_50 split', joinedDaysAgo: 2 })
    await member('hidden', { skills: [TAG, 'python'], consent: false })
    await member('priv', { skills: [TAG, 'python'] })
    await pg().query(`update app.users set profile_visibility = 'private' where id = $1`, [ids.priv])
    await member('susp', { skills: [TAG, 'python'] })
    await pg().query(`update app.community_member_state set suspended_until = now() + interval '3 days' where user_id = $1`, [ids.susp])
    await member('blk', { skills: [TAG, 'python'] })
    await member('blkd', { skills: [TAG, 'python'] })
    asUser('viewer')
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.blk! }))).status).toBe(200)
    asUser('blkd')
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.viewer! }))).status).toBe(200)
  })

  const tagged = (json: Json) => mine(json.members).filter((c: Json) => ['p2', 'p3', 'p4'].some((t) => ids[t] === c.id)).map((c: Json) => c.id)

  it('lists only consenting, active, public, unsuspended, unblocked members', async () => {
    const { json } = await directory('viewer', `skill=${TAG}&sort=newest`)
    const got = new Set(json.members.map((c: Json) => c.id))
    for (const t of ['p2', 'p3', 'p4', 'ada']) expect(got.has(ids[t]), t).toBe(true)
    for (const t of ['viewer', 'hidden', 'priv', 'susp', 'blk', 'blkd']) expect(got.has(ids[t]), `${t} must not be listed`).toBe(false)
  })

  it('sorts by relevance (shared skills and areas), then newest', async () => {
    const { json } = await directory('viewer', `skill=${TAG}&sort=relevance`)
    // p2 shares python and fintech (2) and the tag; p3 shares python (1) and the tag; p4 only the tag; ada has python and fintech
    const order = tagged(json)
    expect(order).toEqual([ids.p2, ids.p3, ids.p4])
    expect(json.members.find((c: Json) => c.id === ids.p2).shared).toEqual(expect.arrayContaining(['python', 'fintech']))
  })

  it('sorts newest first when asked', async () => {
    const { json } = await directory('viewer', `skill=${TAG}&sort=newest`)
    expect(tagged(json)).toEqual([ids.p4, ids.p3, ids.p2])
  })

  it('filters by skill, school, commitment and looking-for text, alone and together', async () => {
    const only = async (q: string) => (await directory('viewer', `${q}&sort=newest`)).json.members.filter((c: Json) => [ids.p2, ids.p3, ids.p4].includes(c.id)).map((c: Json) => c.id)
    expect(await only(`skill=sql`)).toEqual([ids.p2])
    expect(await only(`skill=DESIGN`)).toEqual([ids.p4])
    expect(await only(`skill=${TAG}&school=kiit`)).toEqual([ids.p3])
    expect(await only(`skill=${TAG}&commitment=part_time`)).toEqual([ids.p3])
    expect(await only(`skill=${TAG}&lookingFor=designer`)).toEqual([ids.p3])
    expect(await only(`skill=${TAG}&school=bombay&commitment=full_time&lookingFor=growth`)).toEqual([ids.p2])
    expect(await only(`skill=${TAG}&school=bombay&commitment=part_time`)).toEqual([])
    // an unknown commitment is ignored, not an error
    expect((await directory('viewer', `skill=${TAG}&commitment=bogus`)).res.status).toBe(200)
  })

  it('matches filter text literally, so % and _ are not wildcards', async () => {
    const only = async (q: string) => (await directory('viewer', `${q}&skill=${TAG}`)).json.members.map((c: Json) => c.id)
    expect(await only(`lookingFor=${encodeURIComponent('100%')}`)).toEqual([ids.p4])
    expect(await only(`lookingFor=${encodeURIComponent('50_50')}`)).toEqual([ids.p4])
    expect(await only(`lookingFor=${encodeURIComponent('%')}`)).toEqual([ids.p4])
    expect(await only(`lookingFor=${encodeURIComponent('5_%5')}`)).toEqual([])
  })

  it('adds a recommended strip for a member with a card, led by the best match, and never lists themselves', async () => {
    const { json } = await directory('viewer', '')
    expect(json.hasProfile).toBe(true)
    const ids4 = json.recommended.map((c: Json) => c.id)
    expect(ids4.length).toBeGreaterThan(0)
    expect(ids4.length).toBeLessThanOrEqual(4)
    expect(ids4).not.toContain(ids.viewer)
    for (const c of json.recommended) expect(c.shared.length, c.name).toBeGreaterThan(0)
    // p2 (two shared tags) leads, or ties with a member of another suite's data with two or more
    const p2 = json.recommended.find((c: Json) => c.id === ids.p2)
    expect(p2?.shared).toEqual(expect.arrayContaining(['python', 'fintech']))
  })

  it('gives no recommendations when filtering, paging, or when the viewer has nothing to match', async () => {
    expect((await directory('viewer', `skill=${TAG}`)).json.recommended).toEqual([])
    await member('blank', {})
    const { json } = await directory('blank', '')
    expect(json.hasProfile).toBe(false)
    expect(json.recommended).toEqual([])
  })

  it('leaves out someone already in touch from the strip, and shows the connection on their card', async () => {
    const sent = await sendIntro('viewer', 'p2')
    expect(sent.res.status).toBe(201)
    const { json } = await directory('viewer', '')
    expect(json.recommended.map((c: Json) => c.id)).not.toContain(ids.p2)
    const card = (await directory('viewer', `skill=${TAG}`)).json.members.find((c: Json) => c.id === ids.p2)
    expect(card.connection).toMatchObject({ status: 'requested', direction: 'sent' })
    const theirs = (await directory('p2', `skill=${TAG}`)).json.members.find((c: Json) => c.id === ids.viewer)
    expect(theirs.connection).toMatchObject({ status: 'requested', direction: 'received' })
  })

  it('pages through the whole directory without repeats or gaps, in both orders', async () => {
    // 30 more members under their own tag, so the list spans two pages (24 per page).
    const PAGE_TAG = `pg${stamp}`
    for (let i = 0; i < 30; i++) {
      const tag = `bulk${i}`
      ids[tag] = await createUser({ email: email(tag), cost: 4 })
      await pg().query(`insert into app.community_member_state (user_id, joined_at, confirmed_18_at, consent_at, areas) values ($1, now() - ($2 || ' hours')::interval, now(), now(), $3)`, [ids[tag], String(i + 1), i % 3 === 0 ? ['fintech'] : []])
      await pg().query(`update app.users set skills = $2 where id = $1`, [ids[tag], [PAGE_TAG, i % 2 === 0 ? 'python' : 'sql']])
    }
    for (const sort of ['relevance', 'newest']) {
      const seen: string[] = []
      let before: string | null = null
      let pages = 0
      do {
        const { res, json } = await directory('viewer', `skill=${PAGE_TAG}&sort=${sort}${before ? `&before=${before}` : ''}`)
        expect(res.status).toBe(200)
        seen.push(...json.members.map((c: Json) => c.id))
        before = json.nextCursor
        pages++
      } while (before && pages < 5)
      expect(pages, sort).toBe(2)
      expect(new Set(seen).size, `${sort}: no repeats`).toBe(seen.length)
      expect(seen, `${sort}: every member`).toHaveLength(30)
    }
    // Relevance: the viewer shares python and fintech, so python+fintech members come first.
    const first = (await directory('viewer', `skill=${PAGE_TAG}&sort=relevance`)).json.members[0]
    expect(first.shared).toEqual(expect.arrayContaining(['python', 'fintech']))
  })

  it('refuses a damaged page link', async () => {
    const res = (await directory('viewer', 'before=not-a-cursor')).res
    expect(res.status).toBe(400)
  })
})

describe('intros', () => {
  beforeAll(async () => {
    await member('ivy', { skills: [`i${TAG}`] })
    await member('jon', { skills: [`i${TAG}`] })
    await member('kim', { skills: [`i${TAG}`] })
    await member('lee', { skills: [`i${TAG}`] })
    await member('nonconsent', { consent: false })
  })

  it('needs a joined member and a real note', async () => {
    asUser(null)
    expect((await r.intros.POST(req('POST', undefined, {}))).status).toBe(401)
    expect((await sendIntro('stranger', 'ivy')).res.status).toBe(403)
    expect((await sendIntro('ivy', 'jon', 'hi')).res.status).toBe(400)
    expect((await sendIntro('ivy', 'jon', 'x'.repeat(301))).res.status).toBe(400)
    asUser('ivy')
    expect((await r.intros.POST(req('POST', undefined, { recipientId: ids.ivy, note: 'Talking to myself here.' }))).status).toBe(400)
    expect((await r.intros.POST(req('POST', undefined, { note: 'No recipient given here.' }))).status).toBe(400)
  })

  it('refuses members who are not listed, or who blocked or were blocked', async () => {
    expect((await sendIntro('ivy', 'nonconsent')).res.status).toBe(404)
    expect((await sendIntro('ivy', 'priv')).res.status).toBe(404)
    expect((await sendIntro('ivy', 'susp')).res.status).toBe(404)
    expect((await sendIntro('viewer', 'blk')).res.status).toBe(404)
    expect((await sendIntro('blkd', 'viewer')).res.status).toBe(404)
    expect(await rows(`select 1 from app.community_connections where requester_id = any($1)`, [[ids.ivy, ids.viewer, ids.blkd]])).toHaveLength(1) // only viewer -> p2 from before
  })

  let ivyToJon: string
  it('sends one intro and tells the recipient', async () => {
    const sent = await sendIntro('ivy', 'jon')
    expect(sent.res.status).toBe(201)
    ivyToJon = sent.json.id
    const notes = await rows(`select type, href from app.notifications where user_id = $1 and type = 'community_intro'`, [ids.jon])
    expect(notes).toHaveLength(1)
    expect(notes[0].href).toBe('/dashboard/community/intros')
  })

  it('refuses a second intro to the same person, or one back while theirs is waiting', async () => {
    expect((await sendIntro('ivy', 'jon')).res.status).toBe(409)
    const back = await sendIntro('jon', 'ivy')
    expect(back.res.status).toBe(409)
    expect(back.json.error).toContain('already sent you')
  })

  it('shows the intro in the recipient inbox and in the sender list, and nowhere else', async () => {
    asUser('jon')
    const jon = await read(await r.intros.GET())
    expect(jon.incoming.map((i: Json) => i.id)).toContain(ivyToJon)
    expect(jon.incoming.find((i: Json) => i.id === ivyToJon)).toMatchObject({ note: 'I like what you are building and would like to talk.', other: { id: ids.ivy } })
    asUser('ivy')
    const ivy = await read(await r.intros.GET())
    expect(ivy.sent.map((i: Json) => i.id)).toContain(ivyToJon)
    expect(ivy.incoming.map((i: Json) => i.id)).not.toContain(ivyToJon)
    asUser('kim')
    const kim = await read(await r.intros.GET())
    expect([...kim.incoming, ...kim.sent].map((i: Json) => i.id)).not.toContain(ivyToJon)
  })

  it('lets only the recipient answer, and only the sender withdraw', async () => {
    expect((await answer('ivy', ivyToJon, 'accept')).res.status).toBe(409)
    expect((await answer('kim', ivyToJon, 'accept')).res.status).toBe(404)
    expect((await answer('jon', ivyToJon, 'withdraw')).res.status).toBe(409)
    expect((await answer('jon', ivyToJon, 'bogus')).res.status).toBe(400)
    expect((await answer('jon', 'no-such-id-123', 'accept')).res.status).toBe(404)
    expect((await rows(`select status from app.community_connections where id = $1`, [ivyToJon]))[0].status).toBe('requested')
  })

  it('withdraws, and the sender may ask again', async () => {
    const w = await answer('ivy', ivyToJon, 'withdraw')
    expect(w.json.status).toBe('withdrawn')
    expect((await answer('jon', ivyToJon, 'accept')).res.status).toBe(409)
    const again = await sendIntro('ivy', 'jon', 'Trying once more, now with a clearer reason.')
    expect(again.res.status).toBe(201)
    expect(again.json.id).toBe(ivyToJon) // the pair keeps one row
    expect((await rows(`select count(*)::int n from app.community_connections where least(requester_id, recipient_id) = least($1, $2) and greatest(requester_id, recipient_id) = greatest($1, $2)`, [ids.ivy, ids.jon]))[0].n).toBe(1)
  })

  it('declines, tells nobody, and does not allow another intro', async () => {
    const d = await answer('jon', ivyToJon, 'decline')
    expect(d.json.status).toBe('declined')
    expect(await rows(`select 1 from app.notifications where user_id = $1 and type = 'community_intro_accepted'`, [ids.ivy])).toHaveLength(0)
    expect((await sendIntro('ivy', 'jon')).res.status).toBe(409)
    expect((await sendIntro('jon', 'ivy')).res.status).toBe(409)
  })

  it('accepts, tells the sender, and the pair can then talk', async () => {
    const sent = await sendIntro('kim', 'lee')
    const ok = await answer('lee', sent.json.id, 'accept')
    expect(ok.json.status).toBe('accepted')
    const notes = await rows(`select href from app.notifications where user_id = $1 and type = 'community_intro_accepted'`, [ids.kim])
    expect(notes[0].href).toBe(`/dashboard/community/messages/${sent.json.id}`)
    expect((await sendIntro('kim', 'lee')).res.status).toBe(409)
  })

  it('limits how many intros a member can send in a day', async () => {
    await member('spam', { skills: [`s${TAG}`] })
    const targets: string[] = []
    for (let i = 0; i < 6; i++) {
      await member(`tgt${i}`, {})
      targets.push(`tgt${i}`)
    }
    const statuses: number[] = []
    for (const t of targets) statuses.push((await sendIntro('spam', t)).res.status)
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429])
  })

  it('withdraws a waiting intro when the pair block each other', async () => {
    await member('qa', {})
    await member('qb', {})
    const sent = await sendIntro('qa', 'qb')
    expect(sent.res.status).toBe(201)
    asUser('qb')
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.qa! }))).status).toBe(200)
    expect((await rows(`select status from app.community_connections where id = $1`, [sent.json.id]))[0].status).toBe('withdrawn')
    expect((await answer('qb', sent.json.id, 'accept')).res.status).toBe(404)
  })

  it('shows the counts of what needs attention', async () => {
    await member('bd1', {})
    await member('bd2', {})
    await sendIntro('bd1', 'bd2')
    expect(await connections.getCommunityBadges(ids.bd2!)).toEqual({ newIntros: 1, unreadMessages: 0 })
    expect(await connections.getCommunityBadges(ids.stranger!)).toBeNull()
  })
})

describe('messages', () => {
  let conn: string
  beforeAll(async () => {
    await member('mia', {})
    await member('noa', {})
    await member('oli', {})
  })

  it('is closed until the intro is accepted', async () => {
    const sent = await sendIntro('mia', 'noa')
    conn = sent.json.id
    for (const who of ['mia', 'noa']) {
      expect((await say(who, conn, 'Hello before accepting')).res.status, who).toBe(404)
      expect((await thread(who, conn)).res.status, who).toBe(404)
    }
    expect((await inbox('noa')).json.conversations).toEqual([])
    expect((await answer('noa', conn, 'accept')).res.status).toBe(200)
  })

  it('keeps everyone but the two people out', async () => {
    expect((await thread('oli', conn)).res.status).toBe(404)
    expect((await say('oli', conn, 'Let me in')).res.status).toBe(404)
    expect((await thread('stranger', conn)).res.status).toBe(403)
    asUser(null)
    expect((await r.messages.GET(req('GET'), params({ id: conn }))).status).toBe(401)
  })

  it('sends, validates and tells the other side once', async () => {
    const first = await say('mia', conn, '  Hello Noa, shall we talk about the idea?  ')
    expect(first.res.status).toBe(201)
    expect(first.json.message).toMatchObject({ mine: true, body: 'Hello Noa, shall we talk about the idea?' })
    expect((await say('mia', conn, '   ')).res.status).toBe(400)
    expect((await say('mia', conn, 'x'.repeat(2001))).res.status).toBe(400)
    expect((await say('mia', conn, 'See https://a.example/1 and https://b.example/2 and https://c.example/3 and https://d.example/4 and https://e.example/5 and https://f.example/6')).res.status).toBe(400)
    expect((await say('mia', conn, 'A second message right after the first.')).res.status).toBe(201)
    const notes = await rows(`select 1 from app.notifications where user_id = $1 and type = 'community_message' and read_at is null`, [ids.noa])
    expect(notes).toHaveLength(1)
    expect((await rows(`select 1 from app.notifications where user_id = $1 and type = 'community_message'`, [ids.mia]))).toHaveLength(0)
  })

  it('counts unread per conversation, and reading clears it', async () => {
    const before = (await inbox('noa')).json
    expect(before.conversations).toHaveLength(1)
    expect(before.conversations[0]).toMatchObject({ id: conn, unread: 2, closed: false, other: { id: ids.mia }, lastMessage: { mine: false } })
    expect(before.unreadTotal).toBe(2)
    expect((await inbox('mia')).json.conversations[0]).toMatchObject({ unread: 0, lastMessage: { mine: true } })
    expect(await connections.getCommunityBadges(ids.noa!)).toEqual({ newIntros: 0, unreadMessages: 2 })

    const t = await thread('noa', conn)
    expect(t.res.status).toBe(200)
    expect(t.json.messages.map((m: Json) => [m.mine, m.body])).toEqual([
      [false, 'Hello Noa, shall we talk about the idea?'],
      [false, 'A second message right after the first.'],
    ])
    expect(t.json.thread).toMatchObject({ id: conn, closed: false, other: { id: ids.mia }, introFromMe: false })
    expect((await inbox('noa')).json.unreadTotal).toBe(0)
  })

  it('polls: only messages after the cursor come back, and an empty poll keeps the cursor', async () => {
    const t = await thread('noa', conn)
    const cursor = t.json.cursor as string
    expect(cursor).toBeTruthy()
    const empty = await thread('noa', conn, cursor)
    expect(empty.json.messages).toEqual([])
    expect(empty.json.cursor).toBe(cursor)
    await new Promise((res) => setTimeout(res, 15))
    expect((await say('mia', conn, 'A third message, sent after you opened the thread.')).res.status).toBe(201)
    const next = await thread('noa', conn, cursor)
    expect(next.json.messages.map((m: Json) => m.body)).toEqual(['A third message, sent after you opened the thread.'])
    expect(next.json.cursor).not.toBe(cursor)
    expect((await thread('noa', conn, 'garbage')).res.status).toBe(400)
  })

  it('lets the other side answer, then both see both sides in order', async () => {
    expect((await say('noa', conn, 'Yes, let us talk this week.')).res.status).toBe(201)
    const a = await thread('mia', conn)
    expect(a.json.messages.map((m: Json) => [m.mine, m.body.slice(0, 12)])).toEqual([
      [true, 'Hello Noa, s'],
      [true, 'A second mes'],
      [true, 'A third mess'],
      [false, 'Yes, let us '],
    ])
  })

  it('limits how many messages a member can send in an hour', async () => {
    await member('rob', {})
    await member('sue', {})
    const c = await connect('rob', 'sue')
    const statuses: number[] = []
    for (let i = 0; i < 62; i++) statuses.push((await say('rob', c, `Message number ${i + 1}, all different.`)).res.status)
    expect(statuses.slice(0, 60).every((s) => s === 201)).toBe(true)
    expect(statuses[61]).toBe(429)
  })

  it('closes the thread for both when one blocks the other, and hides it from the list', async () => {
    await member('ted', {})
    await member('uma', {})
    const c = await connect('ted', 'uma')
    expect((await say('ted', c, 'Hello Uma, good to meet you.')).res.status).toBe(201)
    asUser('uma')
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.ted! }))).status).toBe(200)
    expect((await rows(`select closed_reason, closed_at from app.community_connections where id = $1`, [c]))[0]).toMatchObject({ closed_reason: 'blocked' })
    for (const who of ['ted', 'uma']) {
      expect((await say(who, c, 'Anything at all')).res.status, who).toBe(404)
      expect((await thread(who, c)).res.status, who).toBe(404)
      expect((await inbox(who)).json.conversations, who).toEqual([])
    }
    // Lifting the only block reopens the thread (BE-04); a thread closed by a report stays closed.
    asUser('uma')
    expect((await r.blocks.DELETE(req('DELETE'), params({ userId: ids.ted! }))).status).toBe(200)
    expect((await say('ted', c, 'Hello again')).res.status).toBe(201)
    expect((await thread('ted', c)).json.thread.closed).toBe(false)
    expect((await inbox('ted')).json.conversations[0]).toMatchObject({ id: c, closed: false })
  })

  describe('reporting a message', () => {
    let c: string
    let badId: string
    beforeAll(async () => {
      await member('vic', {})
      await member('wes', {})
      c = await connect('vic', 'wes')
      await say('vic', c, 'Nice to meet you, Wes.')
      await new Promise((res) => setTimeout(res, 10))
      await say('wes', c, 'Likewise, Vic. Tell me more.')
      await new Promise((res) => setTimeout(res, 10))
      badId = (await say('vic', c, 'Send me money or I will tell everyone about you.')).json.message.id
    })
    const report = async (tag: string, body: Json) => {
      asUser(tag)
      const res = await r.reports.POST(req('POST', undefined, body))
      return { res, json: await read(res) }
    }

    it('refuses a report from outside the thread, of your own message, or of nothing', async () => {
      expect((await report('oli', { targetType: 'message', targetId: badId, reason: 'harassment' })).res.status).toBe(404)
      expect((await report('vic', { targetType: 'message', targetId: badId, reason: 'harassment' })).res.status).toBe(400)
      expect((await report('wes', { targetType: 'message', targetId: 'nope', reason: 'harassment' })).res.status).toBe(404)
      expect((await rows(`select closed_at from app.community_connections where id = $1`, [c]))[0].closed_at).toBeNull()
    })

    it('records a frozen copy with the messages before it, and closes the thread', async () => {
      const rep = await report('wes', { targetType: 'message', targetId: badId, reason: 'harassment', note: 'A threat.' })
      expect(rep.res.status).toBe(201)
      expect(rep.json.duplicate).toBe(false)
      expect((await report('wes', { targetType: 'message', targetId: badId, reason: 'harassment' })).json.duplicate).toBe(true)
      const [row] = await rows(`select snapshot, target_user_id, status from app.community_reports where target_id = $1`, [badId])
      expect(row.target_user_id).toBe(ids.vic)
      expect(row.snapshot).toMatchObject({ kind: 'message', body: 'Send me money or I will tell everyone about you.' })
      expect(row.snapshot.context.map((m: Json) => m.body)).toEqual(['Nice to meet you, Wes.', 'Likewise, Vic. Tell me more.'])
      expect((await rows(`select closed_reason from app.community_connections where id = $1`, [c]))[0].closed_reason).toBe('reported')
      expect((await say('wes', c, 'Anything')).res.status).toBe(409)
      expect((await say('vic', c, 'Anything')).res.status).toBe(409)
    })

    it('reaches the moderation queue, and a moderator can warn but not hide a message', async () => {
      asUser('mod', 'content_admin')
      const list = await read(await r.adminReports.GET(req('GET')))
      const item = JSON.stringify(list)
      expect(item).toContain('Send me money')
      const reportId = (await rows(`select id from app.community_reports where target_id = $1`, [badId]))[0].id as string
      asUser('mod', 'content_admin')
      expect((await r.adminReport.POST(req('POST', undefined, { action: 'hide', reason: 'Try to hide it' }), params({ id: reportId }))).status).toBe(400)
      const warn = await r.adminReport.POST(req('POST', undefined, { action: 'warn', reason: 'Threatening a member in a private message.' }), params({ id: reportId }))
      expect(warn.status).toBe(200)
      expect((await rows(`select strike_count from app.community_member_state where user_id = $1`, [ids.vic]))[0].strike_count).toBe(1)
      expect((await rows(`select action from app.audit_logs where entity_type = 'community_report' and entity_id = $1`, [reportId]))[0].action).toBe('community_report_warn')
    })
  })

  it('removes a member intros and messages when they are anonymised, keeping a report copy', async () => {
    await member('xan', {})
    await member('yui', {})
    const c = await connect('xan', 'yui')
    await say('xan', c, 'A private note that must go on request.')
    expect((await rows(`select 1 from app.community_messages where connection_id = $1`, [c]))).toHaveLength(1)
    asUser('root', 'super_admin')
    expect(await anonymise.anonymiseMember(ids.xan!)).toEqual({ ok: true })
    expect(await rows(`select 1 from app.community_connections where id = $1`, [c])).toHaveLength(0)
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [c])).toHaveLength(0)
    expect((await inbox('yui')).json.conversations).toEqual([])
  })
})
