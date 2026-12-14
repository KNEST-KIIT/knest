import { afterAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

afterAll(closeDb)

const stamp = Date.now()
const json = (session: Session) => ({ cookie: session.cookie, 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() })
const post = (path: string, session: Session | null, body: unknown) =>
  fetch(`${BASE()}${path}`, { method: 'POST', headers: session ? json(session) : { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() }, body: JSON.stringify(body) })
const tokenOf = (link: string) => link.split('/invite/')[1]!

describe('staff invitations', () => {
  it('invites by email, accepts once for the invited address only, and stores no usable token', async () => {
    const adminEmail = `inviter-${stamp}@invites.test`
    const inviteeEmail = `newstaff-${stamp}@invites.test`
    const strangerEmail = `stranger-${stamp}@invites.test`
    await createUser({ email: adminEmail, staffRole: 'super_admin' })
    const inviteeId = await createUser({ email: inviteeEmail })
    await createUser({ email: strangerEmail })
    const admin = (await login(adminEmail))!
    const invitee = (await login(inviteeEmail))!
    const stranger = (await login(strangerEmail))!

    // create
    const created = await post('/api/admin/invites', admin, { email: inviteeEmail.toUpperCase(), staffRole: 'reviewer', note: 'Welcome aboard' })
    expect(created.status).toBe(201)
    const { link, id } = (await created.json()) as { link: string; id: string }
    const token = tokenOf(link)
    expect(token.length).toBeGreaterThan(30)

    // only a digest is stored, and the audit trail records who invited whom
    const stored = (await db().query('select email, staff_role, token_hash from app.staff_invites where id = $1', [id])).rows[0]
    expect(stored.email).toBe(inviteeEmail)
    expect(stored.staff_role).toBe('reviewer')
    expect(stored.token_hash).not.toContain(token)
    const audit = await db().query("select count(*)::int n from app.audit_logs where action = 'staff_invite_created' and entity_id = $1", [id])
    expect(audit.rows[0].n).toBe(1)

    // a second open invitation for the same address is refused
    const again = await post('/api/admin/invites', admin, { email: inviteeEmail, staffRole: 'super_admin' })
    expect(again.status).toBe(400)

    // the invitation page shows a live link and says nothing about a made-up one
    const page = await get(`/invite/${token}`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('Reviewer')
    const unknown = await get('/invite/not-a-real-token')
    expect(unknown.status).toBe(200)
    expect(await unknown.text()).not.toContain('Reviewer')

    // someone else, signed in as a different address, cannot use the link
    const wrong = await post('/api/invites/accept', stranger, { token })
    expect(wrong.status).toBe(400)
    expect(((await wrong.json()) as { error: string }).error).toContain(inviteeEmail)
    // and neither can a visitor who is not signed in
    expect((await post('/api/invites/accept', null, { token })).status).toBe(401)
    expect((await db().query('select staff_role from app.users where id = $1', [inviteeId])).rows[0].staff_role).toBeNull()

    // the invited person accepts: the role is granted, their sessions end, the link is spent
    const accepted = await post('/api/invites/accept', invitee, { token })
    expect(accepted.status).toBe(200)
    expect(((await accepted.json()) as { role: string }).role).toBe('reviewer')
    expect((await db().query('select staff_role from app.users where id = $1', [inviteeId])).rows[0].staff_role).toBe('reviewer')
    expect((await db().query('select count(*)::int n from app.sessions where user_id = $1', [inviteeId])).rows[0].n).toBe(0)
    expect((await post('/api/invites/accept', (await login(inviteeEmail))!, { token })).status).toBe(400)
    const accepts = await db().query("select count(*)::int n from app.audit_logs where action = 'staff_invite_accepted' and entity_id = $1", [inviteeId])
    expect(accepts.rows[0].n).toBe(1)
  })

  it('refuses invitations from anyone who is not a super admin', async () => {
    const email = `content-${stamp}@invites.test`
    await createUser({ email, staffRole: 'content_admin' })
    const session = (await login(email))!
    const res = await post('/api/admin/invites', session, { email: `x-${stamp}@invites.test`, staffRole: 'reviewer' })
    expect([401, 403, 404]).toContain(res.status)
    expect((await db().query('select count(*)::int n from app.staff_invites where email = $1', [`x-${stamp}@invites.test`])).rows[0].n).toBe(0)
  })

  it('stops a cancelled, replaced or expired link from working', async () => {
    const adminEmail = `inviter2-${stamp}@invites.test`
    await createUser({ email: adminEmail, staffRole: 'super_admin' })
    const admin = (await login(adminEmail))!
    const make = async (label: string) => {
      const email = `${label}-${stamp}@invites.test`
      await createUser({ email })
      const session = (await login(email))!
      const res = await post('/api/admin/invites', admin, { email, staffRole: 'lab_admin' })
      expect(res.status).toBe(201)
      const body = (await res.json()) as { link: string; id: string }
      return { email, session, id: body.id, token: tokenOf(body.link) }
    }

    // cancelled
    const cancelled = await make('cancelled')
    expect((await post(`/api/admin/invites/${cancelled.id}/revoke`, admin, { reason: 'wrong person' })).status).toBe(200)
    expect((await post('/api/invites/accept', cancelled.session, { token: cancelled.token })).status).toBe(400)
    expect((await post(`/api/admin/invites/${cancelled.id}/resend`, admin, {})).status).toBe(400)

    // resent: the old link dies and the new one works
    const resent = await make('resent')
    const fresh = await post(`/api/admin/invites/${resent.id}/resend`, admin, {})
    expect(fresh.status).toBe(200)
    const newToken = tokenOf(((await fresh.json()) as { link: string }).link)
    expect(newToken).not.toBe(resent.token)
    expect((await post('/api/invites/accept', resent.session, { token: resent.token })).status).toBe(400)
    expect((await post('/api/invites/accept', resent.session, { token: newToken })).status).toBe(200)

    // expired
    const expired = await make('expired')
    await db().query("update app.staff_invites set expires_at = now() - interval '1 minute' where id = $1", [expired.id])
    const late = await post('/api/invites/accept', expired.session, { token: expired.token })
    expect(late.status).toBe(400)
    expect(((await late.json()) as { error: string }).error).toContain('expired')
  })

  it('does not accept for an address that has not verified its email', async () => {
    const adminEmail = `inviter3-${stamp}@invites.test`
    const email = `unverified-${stamp}@invites.test`
    await createUser({ email: adminEmail, staffRole: 'super_admin' })
    const userId = await createUser({ email })
    const admin = (await login(adminEmail))!
    const session = (await login(email))!
    const res = await post('/api/admin/invites', admin, { email, staffRole: 'reviewer' })
    const token = tokenOf(((await res.json()) as { link: string }).link)
    await db().query('update app.users set email_verified = null where id = $1', [userId])
    const attempt = await post('/api/invites/accept', session, { token })
    // refused either by the invitation (400) or because an unverified session no longer counts (401)
    expect([400, 401]).toContain(attempt.status)
    expect((await db().query('select staff_role from app.users where id = $1', [userId])).rows[0].staff_role).toBeNull()
  })
})
