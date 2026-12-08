import { afterAll, describe, expect, it } from 'vitest'
import { BASE, captcha, closeDb, createUser, decodeMailHtml, decodeMailText, readMail, uniqueIp } from '../support/helpers'

/**
 * Every email goes out as one message with two parts: the designed HTML version and the plain-text version, carrying
 * the same words and the same link. Checked here on real mail captured by the SMTP stub, not on a rendered string.
 */

const stamp = Date.now()
const mailsTo = (to: string) => readMail().filter((m) => m.to.some((r) => r.includes(to)))

afterAll(closeDb)

describe('outgoing mail has a designed HTML part and a plain-text part', () => {
  it('sends the reset email as multipart, with the same link in both parts', async () => {
    const email = `html-reset-${stamp}@mail.test`
    await createUser({ email, platformRole: 'student' })
    const res = await fetch(`${BASE()}/api/auth/password/reset/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': uniqueIp() },
      body: JSON.stringify({ ...captcha('password-reset'), email }),
    })
    expect(res.status).toBeLessThan(300)

    await expect.poll(() => mailsTo(email).length, { timeout: 20_000 }).toBeGreaterThan(0)
    const raw = mailsTo(email)[0]!.body
    expect(raw).toMatch(/content-type:\s*multipart\/alternative/i)

    const text = decodeMailText(raw)
    const html = decodeMailHtml(raw)
    expect(html).not.toBeNull()

    const link = text.match(/https?:\/\/\S+\/reset\/confirm\?\S+/)?.[0]
    expect(link).toBeTruthy()
    // The button and the printed address in the HTML both carry the same single-use link.
    expect(html).toContain(`href="${link!.replace(/&/g, '&amp;')}"`)
    for (const words of ['Reset your password', 'This link works once and expires in 1 hour.']) {
      expect(text).toContain(words)
      expect(html).toContain(words)
    }
    expect(html).toContain('<html lang="en"')
  })
})
