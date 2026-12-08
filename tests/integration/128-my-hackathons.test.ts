import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser } from '../support/helpers'

/**
 * The dashboard's "Your hackathons" card reads `listMyHackathons`. It must show only live events the person
 * registered for, with their own team and project state, and never a draft or someone else's registration.
 */

vi.mock('server-only', () => ({}))

const stamp = Date.now()
let mine: typeof import('@/server/hackathons/mine')
let appDb: typeof import('@/db/client').db
let schema: typeof import('@/db/schema')
let organiser: string

async function newEvent(slug: string, status: 'draft' | 'open' | 'building') {
  const [row] = await appDb
    .insert(schema.hackathonEvents)
    .values({ slug: `${slug}-${stamp}`, title: `Event ${slug} ${stamp}`, status, organizerId: organiser })
    .returning({ id: schema.hackathonEvents.id })
  return row!.id
}

beforeAll(async () => {
  appDb = (await import('@/db/client')).db
  schema = await import('@/db/schema')
  mine = await import('@/server/hackathons/mine')
  organiser = await createUser({ email: `organiser-${stamp}@mine.test` })
})

afterAll(async () => {
  await closeDb()
})

describe('listMyHackathons', () => {
  it('lists live registrations with team and project state, and leaves out drafts', async () => {
    const student = await createUser({ email: `student-${stamp}@mine.test` })
    const other = await createUser({ email: `other-${stamp}@mine.test` })
    const solo = await newEvent('solo', 'open')
    const teamed = await newEvent('teamed', 'building')
    const draft = await newEvent('draft', 'draft')
    for (const id of [solo, teamed, draft]) await appDb.insert(schema.hackathonRegistrations).values({ hackathonId: id, userId: student })
    await appDb.insert(schema.hackathonRegistrations).values({ hackathonId: solo, userId: other })

    const [team] = await appDb.insert(schema.hackathonTeams).values({ hackathonId: teamed, name: `Rockets ${stamp}`, joinCode: `R${String(stamp).slice(-5)}`, leaderId: student }).returning({ id: schema.hackathonTeams.id })
    await appDb.insert(schema.hackathonTeamMembers).values({ teamId: team!.id, hackathonId: teamed, userId: student, role: 'leader' })
    await appDb.insert(schema.hackathonSubmissions).values({ hackathonId: teamed, teamId: team!.id, status: 'submitted', projectTitle: 'Launchpad' })

    const rows = await mine.listMyHackathons(student)
    const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]))
    expect(Object.keys(bySlug).sort()).toEqual([`solo-${stamp}`, `teamed-${stamp}`].sort())
    expect(bySlug[`solo-${stamp}`]).toMatchObject({ teamName: null, submission: 'none', status: 'open' })
    expect(bySlug[`teamed-${stamp}`]).toMatchObject({ teamName: `Rockets ${stamp}`, submission: 'submitted', status: 'building' })

    // The other person sees only their own registration, without the student's team.
    const theirs = await mine.listMyHackathons(other)
    expect(theirs.map((r) => r.slug)).toEqual([`solo-${stamp}`])
    expect(theirs[0]).toMatchObject({ teamName: null, submission: 'none' })
  })
})
