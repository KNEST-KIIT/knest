import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { closeDb, createUser, db as pg } from '../support/helpers'

/**
 * Community launch readiness: withdrawing the card consent ends direct messages (launch checklist decision 6), and
 * the retention job deletes old messages and handled reports on a configurable period while keeping everything
 * else. Run against the real database with only the session replaced.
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
const ids: Record<string, string> = {}
const as = (tag: string | null) => {
  current = tag ? { id: ids[tag]!, staffRole: null } : null
}
const rows = async (sql: string, values: unknown[] = []) => (await pg().query(sql, values)).rows
const TAGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g']

async function connection(requester: string, recipient: string, status: string, lastMessageMonthsAgo: number | null): Promise<string> {
  const [row] = await rows(
    `insert into app.community_connections (id, requester_id, recipient_id, status, note, responded_at, last_message_at)
     values (gen_random_uuid()::text, $1, $2, $3, 'hello there, would like to talk', now(), case when $4::int is null then null else now() - ($4::int || ' months')::interval end)
     returning id`,
    [ids[requester], ids[recipient], status, lastMessageMonthsAgo],
  )
  if (lastMessageMonthsAgo !== null) {
    await pg().query(
      `insert into app.community_messages (id, connection_id, sender_id, body, created_at)
       values (gen_random_uuid()::text, $1, $2, 'one', now() - ($3::int || ' months')::interval - interval '1 day'),
              (gen_random_uuid()::text, $1, $2, 'two', now() - ($3::int || ' months')::interval)`,
      [row.id, ids[requester], lastMessageMonthsAgo],
    )
  }
  return row.id as string
}

beforeAll(async () => {
  for (const tag of TAGS) {
    ids[tag] = await createUser({ email: `${tag}-${stamp}@retention.test`, platformRole: 'student', cost: 4 })
    await pg().query(`insert into app.community_member_state (user_id, confirmed_18_at, consent_at) values ($1, now(), now())`, [ids[tag]])
  }
})

afterAll(async () => {
  await closeDb()
})

describe('consent withdrawal ends direct messages', () => {
  it('closes accepted conversations and withdraws waiting intros, in both directions', async () => {
    const accepted = await connection('a', 'b', 'accepted', 0)
    const sentWaiting = await connection('a', 'c', 'requested', null)
    const receivedWaiting = await connection('d', 'a', 'requested', null)
    const unrelated = await connection('e', 'f', 'accepted', 0)

    const { setCardConsent } = await import('@/server/community/service')
    const { sendMessage } = await import('@/server/community/connections')
    as('a')
    expect(await setCardConsent(false)).toMatchObject({ ok: true, cardConsent: false })

    const [conv] = await rows(`select status, closed_at, closed_reason from app.community_connections where id = $1`, [accepted])
    expect(conv.status).toBe('accepted')
    expect(conv.closed_at).not.toBeNull()
    expect(conv.closed_reason).toBe('consent_withdrawn')
    const waiting = await rows(`select status from app.community_connections where id = any($1) order by id`, [[sentWaiting, receivedWaiting]])
    expect(waiting.every((w) => w.status === 'withdrawn')).toBe(true)

    // The other person is shut out of the conversation too, and cannot send into it.
    as('b')
    expect(await sendMessage(accepted, { body: 'are you there?' })).toMatchObject({ ok: false, code: 'state' })
    // Nothing was deleted: the earlier messages are still there to read.
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [accepted])).toHaveLength(2)

    // Someone else's conversation is untouched.
    const [other] = await rows(`select closed_at from app.community_connections where id = $1`, [unrelated])
    expect(other.closed_at).toBeNull()
  })

  it('is safe to repeat and does not reopen anything when the card is shown again', async () => {
    const { setCardConsent } = await import('@/server/community/service')
    as('a')
    expect(await setCardConsent(false)).toMatchObject({ ok: true })
    expect(await setCardConsent(true)).toMatchObject({ ok: true, cardConsent: true })
    const [closed] = await rows(`select count(*)::int as n from app.community_connections where closed_reason = 'consent_withdrawn' and (requester_id = $1 or recipient_id = $1)`, [ids.a])
    expect(closed.n).toBe(1)
  })
})

describe('retention job', () => {
  it('counts without deleting in a dry run, then deletes old messages and handled reports only', async () => {
    const { runCommunityRetention } = await import('@/server/community/retention')
    const oldConv = await connection('d', 'e', 'accepted', 14)
    const freshConv = await connection('f', 'g', 'accepted', 2)

    const oldHandled = await rows(
      `insert into app.community_reports (id, reporter_id, target_type, target_id, reason, snapshot, status, resolution, handled_at, created_at)
       values (gen_random_uuid()::text, $1, 'user', $2, 'spam', '{}'::jsonb, 'actioned', 'warn', now() - interval '30 months', now() - interval '31 months') returning id`,
      [ids.b, ids.c],
    )
    const oldOpen = await rows(
      `insert into app.community_reports (id, reporter_id, target_type, target_id, reason, snapshot, status, created_at)
       values (gen_random_uuid()::text, $1, 'user', $2, 'spam', '{}'::jsonb, 'open', now() - interval '40 months') returning id`,
      [ids.d, ids.c],
    )
    const recentHandled = await rows(
      `insert into app.community_reports (id, reporter_id, target_type, target_id, reason, snapshot, status, resolution, handled_at)
       values (gen_random_uuid()::text, $1, 'user', $2, 'spam', '{}'::jsonb, 'dismissed', 'dismiss', now() - interval '2 months') returning id`,
      [ids.e, ids.c],
    )
    await pg().query(
      `insert into app.audit_logs (id, actor_user_id, action, entity_type, entity_id) values (gen_random_uuid()::text, $1, 'community_report_warn', 'community_report', $2)`,
      [ids.b, oldHandled[0].id],
    )

    const config = { messageMonths: 12, reportMonths: 24 }
    const dry = await runCommunityRetention({ dryRun: true, config })
    expect(dry.dryRun).toBe(true)
    expect(dry.messages).toBeGreaterThanOrEqual(2)
    expect(dry.reports).toBeGreaterThanOrEqual(1)
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [oldConv])).toHaveLength(2)

    const real = await runCommunityRetention({ config })
    expect(real.messages).toBeGreaterThanOrEqual(2)
    expect(real.reports).toBeGreaterThanOrEqual(1)
    expect(real.reportAuditRows).toBeGreaterThanOrEqual(1)

    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [oldConv])).toHaveLength(0)
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [freshConv])).toHaveLength(2)
    // The conversation itself, the open report and the recent handled report all stay.
    expect(await rows(`select 1 from app.community_connections where id = $1`, [oldConv])).toHaveLength(1)
    expect(await rows(`select 1 from app.community_reports where id = $1`, [oldOpen[0].id])).toHaveLength(1)
    expect(await rows(`select 1 from app.community_reports where id = $1`, [recentHandled[0].id])).toHaveLength(1)
    expect(await rows(`select 1 from app.community_reports where id = $1`, [oldHandled[0].id])).toHaveLength(0)
    expect(await rows(`select 1 from app.audit_logs where entity_type = 'community_report' and entity_id = $1`, [oldHandled[0].id])).toHaveLength(0)

    // Idempotent: a second run finds nothing more of ours to delete.
    const again = await runCommunityRetention({ config })
    expect(again.messages).toBe(0)
    expect(again.reports).toBe(0)
  })

  it('honours a shorter configured period', async () => {
    const { runCommunityRetention } = await import('@/server/community/retention')
    const conv = await connection('b', 'g', 'accepted', 5)
    const keep = await runCommunityRetention({ config: { messageMonths: 12, reportMonths: 24 } })
    expect(keep.messages).toBe(0)
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [conv])).toHaveLength(2)
    const shorter = await runCommunityRetention({ config: { messageMonths: 3, reportMonths: 24 } })
    expect(shorter.messages).toBeGreaterThanOrEqual(2)
    expect(await rows(`select 1 from app.community_messages where connection_id = $1`, [conv])).toHaveLength(0)
  })
})
