import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, closeDb, createUser, db, get, login, uniqueIp, type Session } from '../support/helpers'

/**
 * The document-screening queue: staff see files that were rejected or are stuck waiting for a verdict, with the detail
 * the applicant never gets, and can ask the applicant to upload again. Program managers and super admins only.
 */

const stamp = Date.now()
const mail = (n: string) => `${n}-${stamp}@screening.test`

let manager: Session
let reviewer: Session
let contentAdmin: Session
let member: Session
let applicantId: string
let applicationId: string
let infectedId: string
let stuckId: string
let cleanId: string

const post = (path: string, who: Session | null) =>
  fetch(`${BASE()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp(), origin: new URL(BASE()).origin, ...(who ? { cookie: who.cookie } : {}) },
  })

async function document(question: string, name: string, status: string, extra: { threat?: string; minutesAgo?: number } = {}) {
  const decided = status === 'pending' ? 'null' : 'now()'
  const clean = status === 'clean'
  const res = await db().query(
    `insert into app.application_documents (id, application_id, question_id, file_name, storage_key, mime_type, file_size, uploaded_at, scan_status, scan_decided_at, scan_threat, scan_reasons, scan_result, scan_event_id, quarantine_bucket, quarantine_key, quarantine_version_id, clean_version_id)
     values (gen_random_uuid()::text, $1, $2, $3, $4, 'application/pdf', 2048, now() - ($5 || ' minutes')::interval, $6::app.document_scan_status, ${decided}, $7, '["PASSWORD_PROTECTED"]'::jsonb, $8, $9, $10, $11, $12, $13) returning id`,
    [
      applicationId, question, name, `key-${stamp}-${question}`, String(extra.minutesAgo ?? 1), status, extra.threat ?? null,
      clean ? 'NO_THREATS_FOUND' : null, clean ? 'evt-1' : null,
      clean ? 'q-bucket' : null, clean ? `q-key-${question}` : null, clean ? 'v1' : null, clean ? 'v2' : null,
    ],
  )
  return res.rows[0].id as string
}

beforeAll(async () => {
  await createUser({ email: mail('manager'), platformRole: 'other', staffRole: 'program_manager' })
  await createUser({ email: mail('reviewer'), platformRole: 'other', staffRole: 'reviewer' })
  await createUser({ email: mail('content'), platformRole: 'other', staffRole: 'content_admin' })
  await createUser({ email: mail('member'), platformRole: 'student' })
  applicantId = await createUser({ email: mail('applicant'), platformRole: 'student' })
  manager = (await login(mail('manager')))!
  reviewer = (await login(mail('reviewer')))!
  contentAdmin = (await login(mail('content')))!
  member = (await login(mail('member')))!
  applicationId = (await db().query("insert into app.applications (id, user_id, program_id, status) values (gen_random_uuid()::text, $1, 960000001, 'draft') returning id", [applicantId])).rows[0].id
  infectedId = await document('q-inf', `infected-${stamp}.pdf`, 'infected', { threat: `Eicar-Test-${stamp}` })
  stuckId = await document('q-stuck', `stuck-${stamp}.pdf`, 'pending', { minutesAgo: 90 })
  cleanId = await document('q-clean', `clean-${stamp}.pdf`, 'clean')
  await document('q-fresh', `fresh-${stamp}.pdf`, 'pending', { minutesAgo: 1 })
})
afterAll(closeDb)

describe('who may see the queue', () => {
  it('is for program managers (and super admins); everyone else gets a not-found', async () => {
    expect((await get('/admin/documents', manager)).status).toBe(200)
    for (const who of [reviewer, contentAdmin, member]) {
      const res = await get('/admin/documents', who)
      expect(await res.text()).not.toContain(`infected-${stamp}.pdf`)
      expect(res.status).toBe(404)
    }
    expect([307, 308, 404]).toContain((await get('/admin/documents')).status)
  })
})

describe('what the queue shows', () => {
  it('lists the rejected file with the scanner detail staff need, and not the clean or fresh ones', async () => {
    const html = await (await get('/admin/documents?view=rejected', manager)).text()
    expect(html).toContain(`infected-${stamp}.pdf`)
    expect(html).toContain('Threat found')
    expect(html).toContain(`Eicar-Test-${stamp}`)
    expect(html).not.toContain(`clean-${stamp}.pdf`)
    expect(html).not.toContain(`fresh-${stamp}.pdf`)
    expect(html).not.toContain(`stuck-${stamp}.pdf`)
  })

  it('lists a file that has waited too long on its own tab', async () => {
    const html = await (await get('/admin/documents?view=waiting', manager)).text()
    expect(html).toContain(`stuck-${stamp}.pdf`)
    expect(html).not.toContain(`fresh-${stamp}.pdf`)
    expect(html).not.toContain(`infected-${stamp}.pdf`)
  })

  it('never shows the threat name to the applicant', async () => {
    const applicantSession = (await login(mail('applicant')))!
    const html = await (await get(`/dashboard/applications/${applicationId}`, applicantSession)).text()
    expect(html).not.toContain(`Eicar-Test-${stamp}`)
  })
})

describe('asking for a new upload', () => {
  it('tells the applicant in plain words, records it, and keeps the threat name to itself', async () => {
    const res = await post(`/api/admin/documents/${infectedId}/request-upload`, manager)
    expect(res.status, await res.clone().text()).toBe(200)
    const note = (await db().query('select title, body from app.notifications where user_id = $1 and type = $2', [applicantId, 'document_screening_failed'])).rows
    expect(note).toHaveLength(1)
    expect(note[0].body).toContain(`infected-${stamp}.pdf`)
    expect(JSON.stringify(note)).not.toContain('Eicar')
    const audit = (await db().query("select action, before from app.audit_logs where entity_type = 'application_document' and entity_id = $1", [infectedId])).rows
    expect(audit).toEqual([{ action: 'document_reupload_requested', before: { scanStatus: 'infected' } }])
  })

  it('also works for a file stuck waiting, and refuses a clean file', async () => {
    expect((await post(`/api/admin/documents/${stuckId}/request-upload`, manager)).status).toBe(200)
    expect((await post(`/api/admin/documents/${cleanId}/request-upload`, manager)).status).toBe(400)
    expect((await post('/api/admin/documents/not-a-document/request-upload', manager)).status).toBe(400)
  })

  it('refuses anyone who is not a program manager or super admin', async () => {
    expect((await post(`/api/admin/documents/${infectedId}/request-upload`, reviewer)).status).toBe(403)
    expect((await post(`/api/admin/documents/${infectedId}/request-upload`, contentAdmin)).status).toBe(403)
    expect((await post(`/api/admin/documents/${infectedId}/request-upload`, member)).status).toBe(403)
    expect((await post(`/api/admin/documents/${infectedId}/request-upload`, null)).status).toBe(401)
  })
})
