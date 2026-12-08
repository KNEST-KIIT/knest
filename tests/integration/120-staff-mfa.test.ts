import { afterAll, describe, expect, it } from 'vitest'
import { BASE, PASSWORD, captcha, closeDb, createUser, db, expectNotFound, get, login, uniqueIp, type Session } from '../support/helpers'
import { totpCode } from '../../src/server/auth/mfa/totp'

/**
 * S-03: a second factor for staff. Enrolment, the sign-in challenge, replay refusal, single-use recovery
 * codes, step-up for a session that did not come from the password form, the audited reset, and the
 * promise that nobody without a staff role is affected.
 */

const stamp = Date.now()

const post = (path: string, body: unknown, session?: Session | null) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), ...(session ? { cookie: session.cookie } : {}) },
    body: JSON.stringify(body),
  })

const passwordStep = (email: string) => post('/api/auth/password/login', { email, password: PASSWORD, ...captcha('login') })

function cookieOf(res: Response): Session | null {
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .filter((c): c is string => Boolean(c))
    .join('; ')
  return cookie ? { cookie } : null
}

/** Signs in a staff account and walks it through enrolment. Returns its secret, recovery codes and verified session. */
async function enrolled(email: string, staffRole: 'reviewer' | 'super_admin' = 'reviewer') {
  const id = await createUser({ email, platformRole: 'other', staffRole })
  const session = (await login(email))!
  expect(session, 'staff without a factor signs in with the password alone').toBeTruthy()
  const begin = await post('/api/auth/mfa/enrol', {}, session)
  expect(begin.status).toBe(200)
  const { secret, uri } = (await begin.json()) as { secret: string; uri: string }
  expect(uri).toContain('otpauth://totp/')
  const done = await post('/api/auth/mfa/confirm', { code: totpCode(secret) }, session)
  expect(done.status).toBe(200)
  const { recoveryCodes } = (await done.json()) as { recoveryCodes: string[] }
  return { id, email, secret, recoveryCodes, session }
}

afterAll(closeDb)

describe('enrolment', () => {
  it('stores the secret as ciphertext and gives ten recovery codes, once', async () => {
    const staff = await enrolled(`mfa-enrol-${stamp}@mfa.test`)
    expect(staff.recoveryCodes).toHaveLength(10)
    const row = (await db().query('select secret_ciphertext, confirmed_at from app.staff_mfa where user_id = $1', [staff.id])).rows[0]
    expect(row.confirmed_at).toBeTruthy()
    expect(row.secret_ciphertext).toMatch(/^enc1\./)
    expect(row.secret_ciphertext).not.toContain(staff.secret)
    const codes = await db().query('select code_hash from app.staff_recovery_codes where user_id = $1', [staff.id])
    expect(codes.rows).toHaveLength(10)
    for (const code of staff.recoveryCodes) expect(codes.rows.some((r) => r.code_hash === code)).toBe(false)
    // A second enrolment is refused while one is confirmed.
    expect((await post('/api/auth/mfa/enrol', {}, staff.session)).status).toBe(409)
  })

  it('refuses a wrong first code and does not turn the factor on', async () => {
    const email = `mfa-wrong-${stamp}@mfa.test`
    const id = await createUser({ email, platformRole: 'other', staffRole: 'reviewer' })
    const session = (await login(email))!
    const { secret } = (await (await post('/api/auth/mfa/enrol', {}, session)).json()) as { secret: string }
    const wrong = totpCode(secret) === '000000' ? '000001' : '000000'
    expect((await post('/api/auth/mfa/confirm', { code: wrong }, session)).status).toBe(400)
    expect((await db().query('select confirmed_at from app.staff_mfa where user_id = $1', [id])).rows[0].confirmed_at).toBeNull()
    // Unconfirmed means the password alone still signs in.
    expect(await login(email)).toBeTruthy()
  })

  it('is not offered to people without a staff role', async () => {
    const email = `mfa-student-${stamp}@mfa.test`
    await createUser({ email, platformRole: 'student' })
    const session = (await login(email))!
    expect(session, 'a student signs in exactly as before').toBeTruthy()
    expect((await post('/api/auth/mfa/enrol', {}, session)).status).toBe(403)
    await expectNotFound(await get('/dashboard/account/security', session))
  })
})

describe('sign-in with a factor', () => {
  it('answers the password step with a challenge and no session', async () => {
    const staff = await enrolled(`mfa-signin-${stamp}@mfa.test`)
    const res = await passwordStep(staff.email)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { mfaRequired?: boolean; challenge?: string }
    expect(body.mfaRequired).toBe(true)
    expect(body.challenge).toBeTruthy()
    expect(cookieOf(res), 'no session cookie before the second step').toBeNull()
  })

  it('refuses a wrong code, a forged challenge and a replayed enrolment code, then accepts the next code', async () => {
    const staff = await enrolled(`mfa-codes-${stamp}@mfa.test`)
    const { challenge } = (await (await passwordStep(staff.email)).json()) as { challenge: string }

    const wrong = await post('/api/auth/password/login/mfa', { challenge, code: '123456' })
    expect(wrong.status).toBe(401)
    expect(cookieOf(wrong)).toBeNull()

    expect((await post('/api/auth/password/login/mfa', { challenge: `${challenge}x`, code: totpCode(staff.secret) })).status).toBe(401)

    // The code that finished enrolment has been used: it cannot open a session.
    expect((await post('/api/auth/password/login/mfa', { challenge, code: totpCode(staff.secret) })).status).toBe(401)

    // The following 30-second step is inside the accepted window, so a real person is not made to wait.
    const next = await post('/api/auth/password/login/mfa', { challenge, code: totpCode(staff.secret, Date.now() + 30_000) })
    expect(next.status).toBe(200)
    const session = cookieOf(next)
    expect(session).toBeTruthy()
    expect((await get('/admin/overview', session)).status).toBe(200)

    // That session is marked verified, and the row says when.
    const row = await db().query('select mfa_verified_at from app.sessions where user_id = $1 order by expires desc limit 1', [staff.id])
    expect(row.rows[0].mfa_verified_at).toBeTruthy()
  })

  it('accepts each recovery code once', async () => {
    const staff = await enrolled(`mfa-recovery-${stamp}@mfa.test`)
    const code = staff.recoveryCodes[0]!
    const first = (await (await passwordStep(staff.email)).json()) as { challenge: string }
    expect((await post('/api/auth/password/login/mfa', { challenge: first.challenge, code })).status).toBe(200)
    const second = (await (await passwordStep(staff.email)).json()) as { challenge: string }
    expect((await post('/api/auth/password/login/mfa', { challenge: second.challenge, code })).status).toBe(401)
    expect((await post('/api/auth/password/login/mfa', { challenge: second.challenge, code: staff.recoveryCodes[1] })).status).toBe(200)
  })

  it('shortens a staff session to twelve hours', async () => {
    const staff = await enrolled(`mfa-lifetime-${stamp}@mfa.test`)
    const hours = await db().query(`select extract(epoch from (expires - now())) / 3600 as h from app.sessions where user_id = $1`, [staff.id])
    for (const row of hours.rows) expect(Number(row.h)).toBeLessThanOrEqual(12.01)
  })
})

describe('a session that has not passed the factor', () => {
  it('is an ordinary member for the staff console and the API until it does', async () => {
    const staff = await enrolled(`mfa-stepup-${stamp}@mfa.test`)
    expect((await get('/admin/overview', staff.session)).status).toBe(200)
    expect((await post('/api/admin/applications/none/status', {}, staff.session)).status, 'a verified reviewer reaches the handler').not.toBe(403)

    // The same session as a Google or e-mail-link sign-in would create it: no second-factor mark.
    await db().query('update app.sessions set mfa_verified_at = null where user_id = $1', [staff.id])

    const page = await get('/admin/overview', staff.session)
    expect([302, 303, 307, 308]).toContain(page.status)
    expect(page.headers.get('location')).toContain('/dashboard/account/security')
    expect((await post('/api/admin/applications/none/status', {}, staff.session)).status).toBe(403)
    expect((await get('/dashboard/account/security', staff.session)).status).toBe(200)

    const bad = await post('/api/auth/mfa/verify', { code: '000000' }, staff.session)
    expect(bad.status).toBe(401)
    const ok = await post('/api/auth/mfa/verify', { code: staff.recoveryCodes[2] }, staff.session)
    expect(ok.status).toBe(200)
    expect((await get('/admin/overview', staff.session)).status).toBe(200)
  })

  it('locks the attempts after a run of wrong codes', async () => {
    const staff = await enrolled(`mfa-lock-${stamp}@mfa.test`)
    await db().query('update app.sessions set mfa_verified_at = null where user_id = $1', [staff.id])
    let last = 0
    for (let i = 0; i < 12; i++) last = (await post('/api/auth/mfa/verify', { code: '000000' }, staff.session)).status
    expect(last).toBe(429)
  })
})

describe('reset by a super admin', () => {
  it('clears the factor, ends the sessions and writes an audit row', async () => {
    const admin = await createUser({ email: `mfa-admin-${stamp}@mfa.test`, platformRole: 'other', staffRole: 'super_admin' })
    const adminSession = (await login(`mfa-admin-${stamp}@mfa.test`))!
    const target = await enrolled(`mfa-target-${stamp}@mfa.test`)

    const done = await post('/api/auth/mfa/reset', { email: target.email }, adminSession)
    expect(done.status).toBe(200)

    expect((await db().query('select 1 from app.staff_mfa where user_id = $1', [target.id])).rowCount).toBe(0)
    expect((await db().query('select 1 from app.staff_recovery_codes where user_id = $1', [target.id])).rowCount).toBe(0)
    expect((await db().query('select 1 from app.sessions where user_id = $1', [target.id])).rowCount).toBe(0)
    const audit = await db().query(`select actor_user_id from app.audit_logs where action = 'staff_mfa_reset' and entity_id = $1`, [target.id])
    expect(audit.rows[0].actor_user_id).toBe(admin)

    // Back to the password alone until they enrol again.
    expect(await login(target.email)).toBeTruthy()
  })

  it('refuses everyone but a super admin, and a super admin resetting themselves', async () => {
    const target = await enrolled(`mfa-target2-${stamp}@mfa.test`)
    expect((await post('/api/auth/mfa/reset', { email: target.email }, target.session)).status).toBe(403)
    expect((await post('/api/auth/mfa/reset', { email: target.email }, null)).status).toBe(401)

    const adminEmail = `mfa-selfreset-${stamp}@mfa.test`
    await createUser({ email: adminEmail, platformRole: 'other', staffRole: 'super_admin' })
    const adminSession = (await login(adminEmail))!
    const res = await post('/api/auth/mfa/reset', { email: adminEmail }, adminSession)
    expect(res.status).toBe(400)
  })
})
