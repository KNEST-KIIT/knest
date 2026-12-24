import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * The hackathon team actions, called in-process against the real database with only the session replaced.
 * They are `'use server'` exports, so anyone can call them; these tests pin what they must hold under that:
 * a draft event stays private, a team never grows past its limit, and a team always has exactly one leader.
 */

vi.mock('server-only', () => ({}))

type Caller = { id: string; staffRole: string | null } | null
let current: Caller = null

vi.mock('@/server/auth/guards', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/server/auth/guards')>()
  return {
    ...real,
    getSessionUser: async () => current,
    requireUserOrThrow: async () => {
      if (!current) throw new real.UnauthorizedError(401)
      return current
    },
  }
})

const stamp = Date.now()
let actions: typeof import('@/server/hackathons/actions')
let appDb: typeof import('@/db/client').db
let schema: typeof import('@/db/schema')

const asUser = (id: string | null) => {
  current = id ? { id, staffRole: null } : null
}

async function newEvent(slug: string, status: 'draft' | 'open' | 'completed', maxTeamSize: number, organizerId: string) {
  const [row] = await appDb
    .insert(schema.hackathonEvents)
    .values({ slug: `${slug}-${stamp}`, title: `Event ${slug}`, status, maxTeamSize, minTeamSize: 1, organizerId })
    .returning({ id: schema.hackathonEvents.id })
  return row!.id
}

async function newRegisteredPerson(eventId: string, tag: string) {
  const id = await createUser({ email: `${tag}-${stamp}@teams.test` })
  await appDb.insert(schema.hackathonRegistrations).values({ hackathonId: eventId, userId: id })
  return id
}

let organiser: string

beforeAll(async () => {
  appDb = (await import('@/db/client')).db
  schema = await import('@/db/schema')
  actions = await import('@/server/hackathons/actions')
  organiser = await createUser({ email: `organiser-${stamp}@teams.test` })
})

afterAll(async () => {
  await closeDb()
})

describe('a draft hackathon is private to everyone who calls the public reads directly', () => {
  it('returns nothing for teams, announcements and the registration count until the event is published', async () => {
    const eventId = await newEvent('draft-reads', 'draft', 4, organiser)
    const leader = await newRegisteredPerson(eventId, 'draftlead')
    asUser(leader)
    // The event is a draft, so the leader cannot make a team either; put the rows in by hand as an organiser would.
    const [team] = await appDb.insert(schema.hackathonTeams).values({ hackathonId: eventId, name: 'Draft team', joinCode: 'DRAFT1', leaderId: leader, lookingForMembers: true }).returning({ id: schema.hackathonTeams.id })
    await appDb.insert(schema.hackathonTeamMembers).values({ teamId: team!.id, hackathonId: eventId, userId: leader, role: 'leader' })
    await appDb.insert(schema.hackathonAnnouncements).values({ hackathonId: eventId, authorId: organiser, title: 'Secret', body: 'Not yet' })

    asUser(null)
    expect(await actions.listOpenTeams(eventId)).toEqual([])
    expect(await actions.listAnnouncements(eventId)).toEqual([])
    expect(await actions.countRegistrations(eventId)).toBe(0)

    await appDb.update(schema.hackathonEvents).set({ status: 'open' }).where(eq(schema.hackathonEvents.id, eventId))
    expect(await actions.listOpenTeams(eventId)).toHaveLength(1)
    expect(await actions.listAnnouncements(eventId)).toHaveLength(1)
    expect(await actions.countRegistrations(eventId)).toBe(1)
  })
})

describe('creating a team', () => {
  it('is refused once the event is no longer accepting teams, and keeps pitch and lists to a sane size', async () => {
    const closed = await newEvent('closed', 'completed', 4, organiser)
    const person = await newRegisteredPerson(closed, 'closedlead')
    asUser(person)
    expect(await actions.createTeam(closed, { name: 'Late team' })).toMatchObject({ ok: false })

    const open = await newEvent('open-create', 'open', 4, organiser)
    const lead = await newRegisteredPerson(open, 'openlead')
    asUser(lead)
    const res = await actions.createTeam(open, { name: 'Big pitch', recruitmentPitch: 'x'.repeat(50_000), techStack: Array.from({ length: 500 }, (_, i) => `t${i}`) })
    expect(res.ok).toBe(true)
    const row = (await pg().query('select recruitment_pitch, tech_stack from app.hackathon_teams where hackathon_id = $1', [open])).rows[0]
    expect(String(row.recruitment_pitch).length).toBe(1000)
    expect(row.tech_stack).toHaveLength(30)
    // The team and its leader row are made together.
    const members = (await pg().query('select role from app.hackathon_team_members where hackathon_id = $1', [open])).rows
    expect(members).toEqual([{ role: 'leader' }])
  })
})

describe('a team never grows past its limit, however many people take the last places at once', () => {
  it('lets exactly the free places through when twelve people join together', async () => {
    const eventId = await newEvent('capacity', 'open', 4, organiser)
    const leader = await newRegisteredPerson(eventId, 'caplead')
    asUser(leader)
    const created = await actions.createTeam(eventId, { name: 'Cap team' })
    expect(created.ok).toBe(true)
    const code = (await pg().query('select join_code from app.hackathon_teams where hackathon_id = $1', [eventId])).rows[0].join_code as string

    const people: string[] = []
    for (let i = 0; i < 12; i++) people.push(await newRegisteredPerson(eventId, `cap${i}`))

    // The session is process-wide in this test, so each call carries its caller through a closure-free queue:
    // run them one after another to set identity, but start the database work together.
    const results = await Promise.all(
      people.map(async (id) => {
        asUser(id)
        const pending = actions.joinTeamByCode(eventId, code)
        // The caller is read at the first await inside the action, so move on only after it has been started.
        await Promise.resolve()
        return pending
      }),
    )
    const joined = results.filter((r) => r.ok).length
    const members = (await pg().query('select count(*)::int c from app.hackathon_team_members where hackathon_id = $1', [eventId])).rows[0].c
    expect(members).toBeLessThanOrEqual(4)
    expect(joined).toBe(members - 1)
    expect(results.some((r) => !r.ok && /maximum size/i.test(r.error))).toBe(true)
  })
})

describe('a team always ends with exactly one leader', () => {
  it('holds when the leader hands over to a member at the very moment that member leaves', async () => {
    const eventId = await newEvent('leader-race', 'open', 4, organiser)
    const leader = await newRegisteredPerson(eventId, 'racelead')
    const member = await newRegisteredPerson(eventId, 'racemember')
    asUser(leader)
    expect((await actions.createTeam(eventId, { name: 'Race team' })).ok).toBe(true)
    const code = (await pg().query('select join_code from app.hackathon_teams where hackathon_id = $1', [eventId])).rows[0].join_code as string
    asUser(member)
    expect((await actions.joinTeamByCode(eventId, code)).ok).toBe(true)

    // Start both without awaiting between them; each reads its caller when it starts.
    asUser(leader)
    const transfer = actions.transferLeadership(eventId, member)
    await Promise.resolve()
    asUser(member)
    const leave = actions.leaveTeam(eventId)
    await Promise.all([transfer, leave])

    const team = (await pg().query('select leader_id from app.hackathon_teams where hackathon_id = $1', [eventId])).rows[0]
    const roles = (await pg().query('select user_id, role from app.hackathon_team_members where hackathon_id = $1', [eventId])).rows as { user_id: string; role: string }[]
    const leaders = roles.filter((r) => r.role === 'leader')
    expect(leaders).toHaveLength(1)
    expect(leaders[0]!.user_id).toBe(team.leader_id)
    expect(roles.some((r) => r.user_id === team.leader_id)).toBe(true)
  })
})

describe('submission team size and disqualification guards', () => {
  it('enforces minTeamSize/allowSolo and prevents edits or scoring on disqualified submissions', async () => {
    const [row] = await appDb
      .insert(schema.hackathonEvents)
      .values({
        slug: `sub-guards-${stamp}`,
        title: 'Team Guard Hack',
        status: 'building',
        minTeamSize: 2,
        maxTeamSize: 4,
        allowSolo: false,
        judgingCriteria: [{ id: 'crit-1', name: 'Impact', weight: 100, description: 'Core criterion' }],
        organizerId: organiser,
      })
      .returning({ id: schema.hackathonEvents.id })
    const eventId = row!.id
    const leader = await newRegisteredPerson(eventId, 'guardlead')
    asUser(leader)
    expect((await actions.createTeam(eventId, { name: 'Solo Attempt' })).ok).toBe(true)
    const teamId = (await pg().query('select id from app.hackathon_teams where hackathon_id = $1', [eventId])).rows[0].id as string

    const draft = await actions.saveSubmissionDraft(eventId, teamId, { projectTitle: 'Draft Project', tagline: 'Test', description: 'Valid test submission body.', repoUrl: 'https://example.com/repo' })
    expect(draft.ok).toBe(true)
    const submissionId = (await pg().query('select id from app.hackathon_submissions where hackathon_id = $1 and team_id = $2', [eventId, teamId])).rows[0].id as string

    // Team only has 1 member, minTeamSize is 2 & allowSolo is false -> must fail submitProject
    const soloSubmit = await actions.submitProject(eventId, teamId)
    expect(soloSubmit.ok).toBe(false)

    // Add second member -> submitProject succeeds
    const teammate = await newRegisteredPerson(eventId, 'guardmate')
    await appDb.insert(schema.hackathonTeamMembers).values({ teamId, hackathonId: eventId, userId: teammate, role: 'member' })
    const okSubmit = await actions.submitProject(eventId, teamId)
    expect(okSubmit.ok).toBe(true)

    // Disqualify submission -> draft saves, resubmission, and judging are blocked
    await appDb.update(schema.hackathonSubmissions).set({ status: 'disqualified' }).where(eq(schema.hackathonSubmissions.id, submissionId))
    const blockedSave = await actions.saveSubmissionDraft(eventId, teamId, { projectTitle: 'Tamper', tagline: 'x', description: 'y', repoUrl: 'https://example.com/repo' })
    expect(blockedSave.ok).toBe(false)
    const blockedResubmit = await actions.submitProject(eventId, teamId)
    expect(blockedResubmit.ok).toBe(false)

    await appDb.update(schema.hackathonEvents).set({ status: 'judging' }).where(eq(schema.hackathonEvents.id, eventId))
    asUser(organiser)
    await appDb.insert(schema.hackathonJudgeAssignments).values({ hackathonId: eventId, submissionId, judgeUserId: organiser })
    const blockedJudge = await actions.submitJudgeScores(eventId, submissionId, [{ criterionId: 'crit-1', score: 8 }])
    expect(blockedJudge.ok).toBe(false)
  })
})
