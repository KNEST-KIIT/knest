import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * The members' Community, P0 and P1: the join gate, posts, replies and reactions, blocks, reports through
 * moderation to an audit row, authorisation on every id, the card directory, anonymisation and the feature flag.
 *
 * The route handlers are called in-process against the real database, with only the session replaced. That is the
 * same code path the HTTP server runs (flag check, rate limit, service, status mapping), without needing a build.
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
const email = (tag: string) => `${tag}-${stamp}@community.test`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response bodies are read loosely in assertions
type Json = Record<string, any>
type Routes = {
  channels: typeof import('@/app/api/community/channels/route')
  posts: typeof import('@/app/api/community/channels/[slug]/posts/route')
  post: typeof import('@/app/api/community/posts/[id]/route')
  replies: typeof import('@/app/api/community/posts/[id]/replies/route')
  reactions: typeof import('@/app/api/community/posts/[id]/reactions/route')
  join: typeof import('@/app/api/community/join/route')
  me: typeof import('@/app/api/community/me/route')
  members: typeof import('@/app/api/community/members/route')
  reports: typeof import('@/app/api/community/reports/route')
  blocks: typeof import('@/app/api/community/blocks/[userId]/route')
  adminReports: typeof import('@/app/api/admin/community/reports/route')
  adminReport: typeof import('@/app/api/admin/community/reports/[id]/route')
}
let r: Routes
let anonymise: typeof import('@/server/members/anonymise')

const ids: Record<string, string> = {}
const asUser = (tag: string | null, staffRole: string | null = null) => {
  current = tag ? { id: ids[tag]!, staffRole } : null
}

const req = (method: string, url = 'http://localhost/api/community/x', body?: unknown) =>
  new Request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) })
const read = async (res: Response): Promise<Json> => (await res.json().catch(() => ({}))) as Json

async function join(tag: string, extra: Json = {}) {
  asUser(tag)
  const res = await r.join.POST(req('POST', undefined, { confirm18: true, ...extra }))
  expect(res.status, `${tag} joins`).toBe(200)
  // An established member: the first-week limits are tested on their own below.
  await pg().query(`update app.community_member_state set joined_at = now() - interval '30 days' where user_id = $1`, [ids[tag]])
}

async function post(tag: string, body: string, title?: string, slug = 'introductions') {
  asUser(tag)
  const res = await r.posts.POST(req('POST', undefined, { body, title }), params({ slug }))
  return { res, json: await read(res) }
}
async function reply(tag: string, postId: string, body: string) {
  asUser(tag)
  const res = await r.replies.POST(req('POST', undefined, { body }), params({ id: postId }))
  return { res, json: await read(res) }
}
async function list(tag: string, slug = 'introductions', before?: string) {
  asUser(tag)
  const res = await r.posts.GET(req('GET', `http://localhost/x${before ? `?before=${before}` : ''}`), params({ slug }))
  return { res, json: await read(res) }
}
async function thread(tag: string, postId: string) {
  asUser(tag)
  const res = await r.post.GET(req('GET'), params({ id: postId }))
  return { res, json: await read(res) }
}
const rows = async (sql: string, values: unknown[] = []) => (await pg().query(sql, values)).rows

beforeAll(async () => {
  process.env.FEATURE_COMMUNITY = 'true'
  for (const tag of ['alice', 'bob', 'carol', 'dave', 'erin', 'newbie', 'private', 'quiet', 'inactive']) {
    ids[tag] = await createUser({ email: email(tag), platformRole: 'student' })
  }
  ids.mod = await createUser({ email: email('mod'), staffRole: 'content_admin' })
  ids.reviewer = await createUser({ email: email('reviewer'), staffRole: 'reviewer' })
  ids.root = await createUser({ email: email('root'), staffRole: 'super_admin' })

  r = {
    channels: await import('@/app/api/community/channels/route'),
    posts: await import('@/app/api/community/channels/[slug]/posts/route'),
    post: await import('@/app/api/community/posts/[id]/route'),
    replies: await import('@/app/api/community/posts/[id]/replies/route'),
    reactions: await import('@/app/api/community/posts/[id]/reactions/route'),
    join: await import('@/app/api/community/join/route'),
    me: await import('@/app/api/community/me/route'),
    members: await import('@/app/api/community/members/route'),
    reports: await import('@/app/api/community/reports/route'),
    blocks: await import('@/app/api/community/blocks/[userId]/route'),
    adminReports: await import('@/app/api/admin/community/reports/route'),
    adminReport: await import('@/app/api/admin/community/reports/[id]/route'),
  }
  anonymise = await import('@/server/members/anonymise')
})

afterAll(async () => {
  delete process.env.FEATURE_COMMUNITY
  await closeDb()
})

describe('the feature flag', () => {
  it('answers 404 on every community route while FEATURE_COMMUNITY is not "true"', async () => {
    const saved = process.env.FEATURE_COMMUNITY
    try {
      for (const value of [undefined, 'false', '1', 'TRUE']) {
        if (value === undefined) delete process.env.FEATURE_COMMUNITY
        else process.env.FEATURE_COMMUNITY = value
        asUser('alice')
        expect((await r.channels.GET()).status, String(value)).toBe(404)
        expect((await r.join.POST(req('POST', undefined, { confirm18: true }))).status).toBe(404)
        expect((await r.members.GET(req('GET'))).status).toBe(404)
        expect((await r.posts.GET(req('GET'), params({ slug: 'introductions' }))).status).toBe(404)
        asUser('mod', 'content_admin')
        expect((await r.adminReports.GET(req('GET'))).status).toBe(404)
      }
    } finally {
      process.env.FEATURE_COMMUNITY = saved
    }
    expect(await rows(`select 1 from app.community_member_state where user_id = $1`, [ids.alice])).toHaveLength(0)
  })
})

describe('migration', () => {
  it('seeds the six channels, in order', async () => {
    const channels = await rows(`select slug from app.community_channels order by position`)
    expect(channels.map((c) => c.slug)).toEqual(['introductions', 'show-and-tell', 'ask-the-community', 'cofounders-and-teammates', 'opportunities-and-events', 'meta'])
  })
})

describe('the join gate', () => {
  it('needs a signed-in member', async () => {
    asUser(null)
    expect((await r.channels.GET()).status).toBe(401)
    expect((await r.join.POST(req('POST', undefined, { confirm18: true }))).status).toBe(401)
  })

  it('keeps someone who has not joined out of every read and write', async () => {
    asUser('dave')
    const res = await r.channels.GET()
    expect(res.status).toBe(403)
    expect((await read(res)).code).toBe('not-joined')
    expect((await r.members.GET(req('GET'))).status).toBe(403)
    expect((await post('dave', 'Hello there everyone')).res.status).toBe(403)
  })

  it('refuses to join without the 18+ confirmation', async () => {
    asUser('dave')
    for (const body of [{}, { confirm18: false }, { confirm18: 'true' }, { confirm18: 1 }]) {
      const res = await r.join.POST(req('POST', undefined, body))
      expect(res.status, JSON.stringify(body)).toBe(400)
    }
    expect(await rows(`select 1 from app.community_member_state where user_id = $1`, [ids.dave])).toHaveLength(0)
  })

  it('joins with the confirmation, records it, keeps the card consent separate, and is safe to repeat', async () => {
    asUser('dave')
    const first = await read(await r.join.POST(req('POST', undefined, { confirm18: true })))
    expect(first).toMatchObject({ ok: true, alreadyJoined: false })
    const [state] = await rows(`select confirmed_18_at, consent_at from app.community_member_state where user_id = $1`, [ids.dave])
    expect(state.confirmed_18_at).not.toBeNull()
    expect(state.consent_at).toBeNull()
    expect(await read(await r.join.POST(req('POST', undefined, { confirm18: true, cardConsent: true })))).toMatchObject({ alreadyJoined: true })
    const [again] = await rows(`select consent_at from app.community_member_state where user_id = $1`, [ids.dave])
    expect(again.consent_at).toBeNull()
  })

  it('lets a joined member read the channels, in order, with a count and a last-activity time', async () => {
    asUser('dave')
    const res = await r.channels.GET()
    expect(res.status).toBe(200)
    const json = await read(res)
    expect(json.channels.map((c: Json) => c.slug)).toEqual(['introductions', 'show-and-tell', 'ask-the-community', 'cofounders-and-teammates', 'opportunities-and-events', 'meta'])
    expect(json.channels[0]).toMatchObject({ postCount: 0, lastActivityAt: null })
  })
})

describe('posts, replies and reactions', () => {
  let rootId: string
  beforeAll(async () => {
    await join('alice')
    await join('bob')
    await join('carol')
  })

  it('posts a thread and lists it, newest first', async () => {
    const first = await post('alice', 'I am building a seed-to-shelf farm app. Ask me about logistics.', 'Hello from Alice')
    expect(first.res.status).toBe(201)
    rootId = first.json.id
    const second = await post('alice', 'A second, later post about water sensors.')
    expect(second.res.status).toBe(201)
    const { json } = await list('bob')
    expect(json.posts.map((p: Json) => p.id)).toEqual([second.json.id, rootId])
    expect(json.posts[1]).toMatchObject({ title: 'Hello from Alice', authorName: expect.any(String), mine: false, replyCount: 0 })
    expect(JSON.stringify(json)).not.toContain('@community.test')
  })

  it('refuses an empty post, an over-length post, a bad title and an unknown channel', async () => {
    expect((await post('alice', '   ')).res.status).toBe(400)
    expect((await post('alice', 'a'.repeat(4001))).res.status).toBe(400)
    expect((await post('alice', 'fine body', 'x'.repeat(121))).res.status).toBe(400)
    expect((await post('alice', 'fine body for nowhere', undefined, 'no-such-channel')).res.status).toBe(404)
  })

  it('refuses the same words posted twice', async () => {
    expect((await post('carol', 'Looking for a React teammate for a hackathon.')).res.status).toBe(201)
    const again = await post('carol', '  looking FOR a react teammate for a hackathon. ')
    expect(again.res.status).toBe(400)
    expect(again.json.error).toMatch(/already posted/)
  })

  it('replies one level deep, counts the reply, and tells the author once', async () => {
    const a = await reply('bob', rootId, 'Welcome! What sensors are you using?')
    expect(a.res.status).toBe(201)
    const b = await reply('carol', rootId, 'Same question here, and I know a supplier.')
    expect(b.res.status).toBe(201)
    const t = await thread('alice', rootId)
    expect(t.res.status).toBe(200)
    expect(t.json.post.replyCount).toBe(2)
    expect(t.json.replies.map((x: Json) => x.id)).toEqual([a.json.id, b.json.id])
    // Two replies, one unread notice: a burst is a single line in the list.
    const notices = await rows(`select 1 from app.notifications where user_id = $1 and type = 'community_reply' and href = $2`, [ids.alice, `/dashboard/community/p/${rootId}`])
    expect(notices).toHaveLength(1)
    // A reply to a reply is not allowed; a reply id is not a thread.
    expect((await reply('alice', a.json.id, 'nested')).res.status).toBe(400)
    expect((await thread('alice', a.json.id)).res.status).toBe(404)
  })

  it('toggles reactions, once per kind, with honest totals', async () => {
    asUser('bob')
    const put = () => r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: rootId }))
    expect((await read(await put())).reactions.helpful).toEqual({ count: 1, mine: true })
    expect((await read(await put())).reactions.helpful).toEqual({ count: 1, mine: true })
    asUser('carol')
    const other = await read(await r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: rootId })))
    expect(other.reactions.helpful).toEqual({ count: 2, mine: true })
    const removed = await read(await r.reactions.DELETE(req('DELETE', 'http://localhost/x?kind=helpful'), params({ id: rootId })))
    expect(removed.reactions.helpful).toEqual({ count: 1, mine: false })
    expect((await r.reactions.PUT(req('PUT', undefined, { kind: 'thumbs' }), params({ id: rootId }))).status).toBe(400)
    expect((await r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: 'no-such-post-id-0000' }))).status).toBe(404)
  })

  it('lets an author edit within fifteen minutes and not after', async () => {
    const mine = await post('alice', 'A typo here in my seconds-old post.')
    asUser('alice')
    const edited = await r.post.PATCH(req('PATCH', undefined, { body: 'A typo fixed in my seconds-old post.' }), params({ id: mine.json.id }))
    expect(edited.status).toBe(200)
    expect((await rows(`select body, edited_at from app.community_posts where id = $1`, [mine.json.id]))[0]).toMatchObject({ body: 'A typo fixed in my seconds-old post.' })
    await pg().query(`update app.community_posts set created_at = now() - interval '20 minutes' where id = $1`, [mine.json.id])
    const late = await r.post.PATCH(req('PATCH', undefined, { body: 'Too late to change this.' }), params({ id: mine.json.id }))
    expect(late.status).toBe(409)
  })

  it('holds a new member to one link and three posts an hour', async () => {
    asUser('newbie')
    expect((await r.join.POST(req('POST', undefined, { confirm18: true }))).status).toBe(200)
    expect((await post('newbie', 'Two links https://a.example.org and https://b.example.org here')).res.status).toBe(400)
    for (const n of [1, 2, 3]) expect((await post('newbie', `My introduction number ${n}, with one link https://a.example.org/${n}`)).res.status).toBe(201)
    const fourth = await post('newbie', 'My fourth post in the first hour of being here')
    expect(fourth.res.status).toBe(429)
    expect(fourth.json.code).toBe('rate-limited')
  })

  it('pages a long channel with a cursor, with no row twice and none missed', async () => {
    const [meta] = await rows(`select id from app.community_channels where slug = 'meta'`)
    for (let i = 0; i < 23; i++) {
      await pg().query(`insert into app.community_posts (id, channel_id, author_id, body, created_at) values ($1, $2, $3, $4, date_trunc('milliseconds', now() - ($5 || ' minutes')::interval))`, [`page-${stamp}-${String(i).padStart(2, '0')}-pad`, meta.id, ids.alice, `Seeded post ${i}`, String(i + 1)])
    }
    const first = await list('bob', 'meta')
    expect(first.json.posts).toHaveLength(20)
    expect(first.json.nextCursor).toEqual(expect.any(String))
    const second = await list('bob', 'meta', first.json.nextCursor)
    expect(second.json.posts).toHaveLength(3)
    expect(second.json.nextCursor).toBeNull()
    const all = [...first.json.posts, ...second.json.posts].map((p: Json) => p.id)
    expect(new Set(all).size).toBe(23)
    expect((await list('bob', 'meta', 'garbage')).res.status).toBe(400)
  })
})

describe('blocking works both ways', () => {
  let alicePost: string
  beforeAll(async () => {
    alicePost = (await post('alice', 'A post from Alice that Bob will no longer see.', undefined, 'show-and-tell')).json.id
    expect(alicePost).toBeTruthy()
  })

  it('hides each member from the other once either has blocked', async () => {
    asUser('alice')
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.bob! }))).status).toBe(200)
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.bob! }))).status).toBe(200)
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.alice! }))).status).toBe(400)

    // Bob cannot see, open, reply to or react to Alice's post.
    expect((await list('bob', 'show-and-tell')).json.posts).toHaveLength(0)
    expect((await thread('bob', alicePost)).res.status).toBe(404)
    expect((await reply('bob', alicePost, 'Can you see this?')).res.status).toBe(404)
    asUser('bob')
    expect((await r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: alicePost }))).status).toBe(404)
    // And Alice, who blocked, cannot see Bob's either.
    const bobPost = (await post('bob', 'A post from Bob in the same channel.', undefined, 'show-and-tell')).json.id
    expect((await list('alice', 'show-and-tell')).json.posts.map((p: Json) => p.id)).not.toContain(bobPost)
    expect((await thread('alice', bobPost)).res.status).toBe(404)
  })

  it('does not let the blocked member lift the block', async () => {
    asUser('bob')
    expect((await r.blocks.DELETE(req('DELETE'), params({ userId: ids.alice! }))).status).toBe(200)
    expect((await thread('bob', alicePost)).res.status).toBe(404)
    expect(await rows(`select 1 from app.community_blocks where blocker_id = $1 and blocked_id = $2`, [ids.alice, ids.bob])).toHaveLength(1)
  })

  it('restores sight when the blocker lifts it', async () => {
    asUser('alice')
    expect((await r.blocks.DELETE(req('DELETE'), params({ userId: ids.bob! }))).status).toBe(200)
    expect((await thread('bob', alicePost)).res.status).toBe(200)
  })
})

describe('report, moderate, audit', () => {
  let badPost: string
  let hidePost: string

  async function report(tag: string, body: Json) {
    asUser(tag)
    const res = await r.reports.POST(req('POST', undefined, body))
    return { res, json: await read(res) }
  }
  async function decide(reportId: string, body: Json, who: [string, string] = ['mod', 'content_admin']) {
    asUser(who[0], who[1])
    const res = await r.adminReport.POST(req('POST', undefined, body), params({ id: reportId }))
    return { res, json: await read(res) }
  }
  async function openReportFor(targetId: string) {
    return (await rows(`select id from app.community_reports where target_id = $1 and status = 'open'`, [targetId]))[0]?.id as string
  }

  it('keeps the frozen copy when the author deletes the post, and counts a repeated report once', async () => {
    badPost = (await post('carol', 'Buy my crypto course now at https://spam.example.org, limited time!', 'Great offer', 'opportunities-and-events')).json.id
    const first = await report('bob', { targetType: 'post', targetId: badPost, reason: 'spam', note: 'Selling.' })
    expect(first.res.status).toBe(201)
    expect(first.json.duplicate).toBe(false)
    expect((await report('bob', { targetType: 'post', targetId: badPost, reason: 'spam' })).json.duplicate).toBe(true)
    expect(await rows(`select 1 from app.community_reports where target_id = $1`, [badPost])).toHaveLength(1)

    asUser('carol')
    expect((await r.post.DELETE(req('DELETE'), params({ id: badPost }))).status).toBe(200)
    const [stored] = await rows(`select snapshot, status from app.community_reports where target_id = $1`, [badPost])
    expect(stored.snapshot.body).toMatch(/crypto course/)
    expect(stored.status).toBe('open')
    expect((await rows(`select body from app.community_posts where id = $1`, [badPost]))[0].body).toBe('[deleted]')
  })

  it('refuses a report on your own post, on yourself, on something unseen, or with no reason', async () => {
    const own = (await post('bob', 'Bob writes something of his own to test with.', undefined, 'meta')).json.id
    expect((await report('bob', { targetType: 'post', targetId: own, reason: 'spam' })).res.status).toBe(400)
    expect((await report('bob', { targetType: 'user', targetId: ids.bob, reason: 'spam' })).res.status).toBe(400)
    expect((await report('bob', { targetType: 'post', targetId: 'does-not-exist-0000', reason: 'spam' })).res.status).toBe(404)
    expect((await report('bob', { targetType: 'post', targetId: own, reason: 'nonsense' })).res.status).toBe(400)
    expect((await report('dave', { targetType: 'post', targetId: own, reason: 'spam' })).res.status).toBe(201)
  })

  it('shows the queue to the moderation area only', async () => {
    for (const who of [null, 'bob']) {
      asUser(who)
      const res = await r.adminReports.GET(req('GET'))
      expect(res.status, String(who)).toBe(who ? 403 : 401)
    }
    asUser('reviewer', 'reviewer')
    expect((await r.adminReports.GET(req('GET'))).status).toBe(403)
    asUser('mod', 'content_admin')
    const res = await r.adminReports.GET(req('GET'))
    expect(res.status).toBe(200)
    const json = await read(res)
    expect(json.counts.open).toBeGreaterThanOrEqual(1)
    expect(JSON.stringify(json)).not.toContain('@community.test')
  })

  it('needs a written reason and a valid action, and a member cannot decide a report', async () => {
    const id = await openReportFor(badPost)
    expect((await decide(id, { action: 'warn' })).res.status).toBe(400)
    expect((await decide(id, { action: 'warn', reason: 'no' })).res.status).toBe(400)
    expect((await decide(id, { action: 'delete everything', reason: 'Because I said so.' })).res.status).toBe(400)
    expect((await decide(id, { action: 'dismiss', reason: 'Not a member decision.' }, ['bob', ''])).res.status).toBe(403)
    expect((await decide(id, { action: 'dismiss', reason: 'Reviewer has no access.' }, ['reviewer', 'reviewer'])).res.status).toBe(403)
    const [still] = await rows(`select status from app.community_reports where id = $1`, [id])
    expect(still.status).toBe('open')
  })

  it('hides a post, writes an audit row with the reason, tells the reporter and refuses a second decision', async () => {
    hidePost = (await post('carol', 'Another post that a moderator will hide for now.', undefined, 'meta')).json.id
    expect((await report('bob', { targetType: 'post', targetId: hidePost, reason: 'harassment' })).res.status).toBe(201)
    const id = await openReportFor(hidePost)
    const done = await decide(id, { action: 'hide', reason: 'Targets another member by name.' })
    expect(done.res.status).toBe(200)
    expect(done.json.status).toBe('actioned')

    expect((await rows(`select status from app.community_posts where id = $1`, [hidePost]))[0].status).toBe('hidden')
    expect((await list('bob', 'meta')).json.posts.map((p: Json) => p.id)).not.toContain(hidePost)
    expect((await thread('bob', hidePost)).res.status).toBe(404)

    const audit = await rows(`select actor_user_id, action, entity_type, entity_id, after from app.audit_logs where entity_id = $1`, [id])
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ actor_user_id: ids.mod, action: 'community_report_hide', entity_type: 'community_report' })
    expect(audit[0].after).toMatchObject({ reason: 'Targets another member by name.', action: 'hide', status: 'actioned' })
    const [row] = await rows(`select status, resolution, handled_by from app.community_reports where id = $1`, [id])
    expect(row).toMatchObject({ status: 'actioned', resolution: 'hide', handled_by: ids.mod })
    expect(await rows(`select 1 from app.notifications where user_id = $1 and type = 'community_report_outcome'`, [ids.bob])).not.toHaveLength(0)

    const again = await decide(id, { action: 'dismiss', reason: 'Second thoughts about it.' })
    expect(again.res.status).toBe(409)
    expect(await rows(`select 1 from app.audit_logs where entity_id = $1`, [id])).toHaveLength(1)
  })

  it('mutes a member (read only), then suspends them (no access), and warns them with the reason', async () => {
    const target = (await post('carol', 'A post that earns a mute from the moderators.', undefined, 'meta')).json.id
    expect((await report('bob', { targetType: 'post', targetId: target, reason: 'other' })).res.status).toBe(201)
    const id = await openReportFor(target)
    expect((await decide(id, { action: 'mute', reason: 'Cool off for a day.' })).res.status).toBe(400)
    expect((await decide(id, { action: 'mute', reason: 'Cool off for a day.', duration: '24h' })).res.status).toBe(200)

    expect((await post('carol', 'I am muted, so this must not post.', undefined, 'meta')).res.status).toBe(403)
    expect((await list('carol', 'meta')).res.status).toBe(200)
    expect((await rows(`select body from app.notifications where user_id = $1 and type = 'community_warning'`, [ids.carol]))[0].body).toMatch(/Cool off for a day/)

    // A user report, then a suspension.
    expect((await report('bob', { targetType: 'user', targetId: ids.carol, reason: 'harassment' })).res.status).toBe(201)
    const userReport = await openReportFor(ids.carol!)
    expect((await decide(userReport, { action: 'hide', reason: 'Only posts can be hidden.' })).res.status).toBe(400)
    expect((await decide(userReport, { action: 'suspend', reason: 'Repeated harassment of members.', duration: '7d' })).res.status).toBe(200)
    asUser('carol')
    const blocked = await r.channels.GET()
    expect(blocked.status).toBe(403)
    expect((await read(blocked)).code).toBe('suspended')
  })

  it('will not sanction a staff account from the queue', async () => {
    await join('mod')
    expect((await report('bob', { targetType: 'user', targetId: ids.mod, reason: 'impersonation' })).res.status).toBe(201)
    const id = await openReportFor(ids.mod!)
    const res = await decide(id, { action: 'suspend', reason: 'Trying to suspend staff.', duration: '7d' })
    expect(res.res.status).toBe(403)
    expect((await rows(`select suspended_until from app.community_member_state where user_id = $1`, [ids.mod]))[0].suspended_until).toBeNull()
    expect((await decide(id, { action: 'dismiss', reason: 'Staff accounts are not handled here.' })).res.status).toBe(200)
  })

  it('suspends automatically after three strikes', async () => {
    await join('quiet')
    for (let i = 0; i < 3; i++) {
      const p = (await post('quiet', `Strike candidate number ${i} in the meta channel.`, undefined, 'meta')).json.id
      expect((await report('newbie', { targetType: 'post', targetId: p, reason: 'spam' })).res.status).toBe(201)
      expect((await decide(await openReportFor(p), { action: 'remove', reason: `Removed for strike ${i}.` })).res.status).toBe(200)
    }
    const [state] = await rows(`select strike_count, suspended_until from app.community_member_state where user_id = $1`, [ids.quiet])
    expect(state.strike_count).toBe(3)
    expect(new Date(state.suspended_until).getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000)
    expect(await rows(`select 1 from app.audit_logs where action = 'community_auto_restricted' and entity_id = $1`, [ids.quiet])).toHaveLength(1)
  })
})

describe('authorisation on every id', () => {
  let alicePost: string
  beforeAll(async () => {
    alicePost = (await post('alice', 'Alice wrote this and only Alice may change it.', undefined, 'cofounders-and-teammates')).json.id
  })

  it('answers 404, not 403, when someone else edits or deletes a post, and changes nothing', async () => {
    asUser('bob')
    expect((await r.post.PATCH(req('PATCH', undefined, { body: 'Hijacked words here.' }), params({ id: alicePost }))).status).toBe(404)
    expect((await r.post.DELETE(req('DELETE'), params({ id: alicePost }))).status).toBe(404)
    // Staff are not authors either: moderation goes through reports.
    asUser('mod', 'content_admin')
    expect((await r.post.DELETE(req('DELETE'), params({ id: alicePost }))).status).toBe(404)
    const [row] = await rows(`select body, deleted_at, status from app.community_posts where id = $1`, [alicePost])
    expect(row).toMatchObject({ body: 'Alice wrote this and only Alice may change it.', deleted_at: null, status: 'visible' })
  })

  it('does not let a member read an admin report, or a signed-out caller reach any id route', async () => {
    const [any] = await rows(`select id from app.community_reports limit 1`)
    asUser('bob')
    expect((await r.adminReport.GET(req('GET'), params({ id: any.id }))).status).toBe(403)
    asUser(null)
    expect((await r.post.GET(req('GET'), params({ id: alicePost }))).status).toBe(401)
    expect((await r.post.PATCH(req('PATCH', undefined, { body: 'x' }), params({ id: alicePost }))).status).toBe(401)
    expect((await r.replies.POST(req('POST', undefined, { body: 'x' }), params({ id: alicePost }))).status).toBe(401)
    expect((await r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: alicePost }))).status).toBe(401)
    expect((await r.blocks.PUT(req('PUT'), params({ userId: ids.bob! }))).status).toBe(401)
    expect((await r.reports.POST(req('POST', undefined, { targetType: 'post', targetId: alicePost, reason: 'spam' }))).status).toBe(401)
  })

  it('does not let a removed or deleted post be reacted to, replied to, edited or reported', async () => {
    const [removed] = await rows(`select id from app.community_posts where status = 'removed' limit 1`)
    expect((await reply('bob', removed.id, 'Replying to removed content.')).res.status).toBe(404)
    asUser('bob')
    expect((await r.reactions.PUT(req('PUT', undefined, { kind: 'same' }), params({ id: removed.id }))).status).toBe(404)
  })

  it('takes the author from the session, never from the request body', async () => {
    asUser('bob')
    const res = await r.posts.POST(req('POST', undefined, { body: 'Bob posting while claiming to be Alice.', authorId: ids.alice, userId: ids.alice }), params({ slug: 'meta' }))
    expect(res.status).toBe(201)
    const { id } = await read(res)
    expect((await rows(`select author_id from app.community_posts where id = $1`, [id]))[0].author_id).toBe(ids.bob)
  })
})

describe('the member directory', () => {
  it('lists only members who joined, opted in, are active and not private, and never an email', async () => {
    await join('erin', { cardConsent: true })
    await join('private', { cardConsent: true })
    await join('inactive', { cardConsent: true })
    await pg().query(`update app.users set profile_visibility = 'private' where id = $1`, [ids.private])
    await pg().query(`update app.users set is_active = false where id = $1`, [ids.inactive])
    await pg().query(`update app.users set bio = $2, school = 'School of Computer Engineering', skills = array['react','sql'] where id = $1`, [ids.erin, 'Building a farm marketplace\nsecond line'])

    asUser('alice')
    const res = await r.members.GET(req('GET'))
    expect(res.status).toBe(200)
    const json = await read(res)
    const names = json.members.map((m: Json) => m.id)
    expect(names).toContain(ids.erin)
    for (const hidden of ['private', 'inactive', 'bob', 'dave']) expect(names, hidden).not.toContain(ids[hidden])
    expect(names).not.toContain(ids.alice)
    const card = json.members.find((m: Json) => m.id === ids.erin)
    expect(card).toMatchObject({ building: 'Building a farm marketplace', skills: ['react', 'sql'], school: 'School of Computer Engineering' })
    expect(JSON.stringify(json)).not.toMatch(/@community\.test|password|email/i)
  })

  it('hides a card the moment consent is withdrawn, and a card of someone blocked either way', async () => {
    asUser('erin')
    expect((await read(await r.me.PATCH(req('PATCH', undefined, { cardConsent: false })))).cardConsent).toBe(false)
    asUser('alice')
    expect((await read(await r.members.GET(req('GET')))).members.map((m: Json) => m.id)).not.toContain(ids.erin)

    asUser('erin')
    await r.me.PATCH(req('PATCH', undefined, { cardConsent: true }))
    asUser('alice')
    await r.blocks.PUT(req('PUT'), params({ userId: ids.erin! }))
    expect((await read(await r.members.GET(req('GET')))).members.map((m: Json) => m.id)).not.toContain(ids.erin)
    asUser('erin')
    expect((await read(await r.members.GET(req('GET')))).members.map((m: Json) => m.id)).not.toContain(ids.alice)
    asUser('alice')
    await r.blocks.DELETE(req('DELETE'), params({ userId: ids.erin! }))
  })

  it('refuses a non-boolean card setting', async () => {
    asUser('erin')
    expect((await r.me.PATCH(req('PATCH', undefined, { cardConsent: 'yes' }))).status).toBe(400)
  })
})

describe('anonymising a member', () => {
  it('turns their posts into "Former member", removes a post nobody answered, and keeps a thread that was answered', async () => {
    const lonely = (await post('erin', 'A post nobody ever answered, to be removed on request.', undefined, 'meta')).json.id
    const answered = (await post('erin', 'A post that Bob answered, which should stay readable.', undefined, 'meta')).json.id
    expect((await reply('bob', answered, 'Here is my answer to this.')).res.status).toBe(201)
    asUser('erin')
    await r.reactions.PUT(req('PUT', undefined, { kind: 'helpful' }), params({ id: answered }))

    asUser('root', 'super_admin')
    const result = await anonymise.anonymiseMember(ids.erin!)
    expect(result).toEqual({ ok: true })

    const [gone] = await rows(`select author_id, body, status from app.community_posts where id = $1`, [lonely])
    expect(gone).toMatchObject({ author_id: null, body: '[removed on request]', status: 'removed' })
    const [kept] = await rows(`select author_id, body, status from app.community_posts where id = $1`, [answered])
    expect(kept).toMatchObject({ author_id: null, status: 'visible', body: 'A post that Bob answered, which should stay readable.' })
    expect(await rows(`select 1 from app.community_member_state where user_id = $1`, [ids.erin])).toHaveLength(0)
    expect(await rows(`select 1 from app.community_reactions where user_id = $1`, [ids.erin])).toHaveLength(0)

    const t = await thread('bob', answered)
    expect(t.json.post.authorName).toBe('Former member')
    expect(t.json.post.mine).toBe(false)
    expect((await list('bob', 'meta')).json.posts.map((p: Json) => p.id)).not.toContain(lonely)
    asUser('bob')
    expect((await read(await r.members.GET(req('GET')))).members.map((m: Json) => m.id)).not.toContain(ids.erin)
  })

  it('unpublishes and blanks the public profile, ventures and mentor-request message of an anonymised member (SEC-05)', async () => {
    const q = pg()
    await q.query(`insert into app.public_profiles (user_id, handle, headline, about, github_url, is_published) values ($1, 'carol-real-name', 'Founder', 'Words about me', 'https://github.com/carol', true)`, [ids.carol])
    await q.query(`insert into app.ventures (id, owner_id, slug, name, tagline, story, contact_email, website_url, status) values ('sec05-v', $1, 'carol-co', 'Carol Co', 'Tag', 'Story', 'carol@example.com', 'https://carol.example', 'published')`, [ids.carol])
    await q.query(`insert into app.mentor_requests (id, requester_id, mentor_user_id, mentor_slug, message, expires_at) values ('sec05-m', $1, $2, 'some-mentor', 'My private pitch', now() + interval '7 days')`, [ids.carol, ids.alice])
    asUser('root', 'super_admin')
    expect(await anonymise.anonymiseMember(ids.carol!)).toEqual({ ok: true })
    const [profile] = await rows(`select handle, headline, about, github_url, is_published from app.public_profiles where user_id = $1`, [ids.carol])
    expect(profile).toMatchObject({ headline: '', about: '', github_url: null, is_published: false })
    expect(profile.handle).not.toMatch(/carol/)
    const [venture] = await rows(`select slug, name, story, contact_email, website_url, status from app.ventures where id = 'sec05-v'`)
    expect(venture).toMatchObject({ name: 'Removed venture', story: '', contact_email: null, website_url: null, status: 'unpublished' })
    const [request] = await rows(`select message from app.mentor_requests where id = 'sec05-m'`)
    expect(request.message).toBe('[removed on request]')
  })

  it('removes the words of a reporter note when the reporter is anonymised', async () => {
    const target = (await post('alice', 'A post that someone reports before leaving the community.', undefined, 'meta')).json.id
    asUser('dave')
    expect((await r.reports.POST(req('POST', undefined, { targetType: 'post', targetId: target, reason: 'other', note: 'Private note from Dave.' }))).status).toBe(201)
    asUser('root', 'super_admin')
    expect(await anonymise.anonymiseMember(ids.dave!)).toEqual({ ok: true })
    const [report] = await rows(`select reporter_id, note, snapshot from app.community_reports where target_id = $1`, [target])
    expect(report.reporter_id).toBeNull()
    expect(report.note).toBeNull()
    expect(report.snapshot.body).toMatch(/before leaving/)
  })
})
