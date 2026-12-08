import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderEmail, safeHref, type EmailSpec } from './layout'
import { emailColor, emailColorSource } from './tokens'

const base: EmailSpec = {
  subject: 'Reset your KNEST password',
  preheader: 'The link works for one hour.',
  kicker: 'Account',
  heading: 'Reset your password',
  paragraphs: ['Someone asked to reset the password for this address.'],
  action: { label: 'Choose a new password', url: 'https://kiitnest.com/reset?token=abc', showUrl: true },
  notes: ['This link expires in 1 hour.'],
  reason: 'You received this because a password reset was requested for this address.',
}

describe('email tokens', () => {
  it('match the site tokens, so the brand is defined once', () => {
    const css = readFileSync(path.join(process.cwd(), 'src/styles/tokens.css'), 'utf8')
    for (const [key, token] of Object.entries(emailColorSource)) {
      const match = css.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`))
      expect(match, `${token} is defined in tokens.css`).not.toBeNull()
      expect(emailColor[key as keyof typeof emailColor].toLowerCase()).toBe(match![1]!.toLowerCase())
    }
  })
})

describe('renderEmail', () => {
  it('puts the same words in the HTML and the plain text', () => {
    const out = renderEmail(base)
    for (const words of ['Reset your password', 'Someone asked to reset the password', 'Choose a new password', 'This link expires in 1 hour.', 'a password reset was requested']) {
      expect(out.text).toContain(words)
      expect(out.html).toContain(words)
    }
    expect(out.text).toContain('https://kiitnest.com/reset?token=abc')
    expect(out.html).toContain('href="https://kiitnest.com/reset?token=abc"')
  })

  it('escapes every dynamic value in the HTML', () => {
    const out = renderEmail({ ...base, heading: '<script>x</script>', quote: { attribution: 'From "Ops" & co', text: '<img src=x onerror=alert(1)>' } })
    expect(out.html).not.toContain('<script>x</script>')
    expect(out.html).not.toContain('<img src=x')
    expect(out.html).toContain('&lt;script&gt;')
    expect(out.html).toContain('From &quot;Ops&quot; &amp; co')
  })

  it('never links a non-web address', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull()
    expect(safeHref('/relative/path')).toBeNull()
    expect(safeHref('https://kiitnest.com/a')).toBe('https://kiitnest.com/a')
    const out = renderEmail({ ...base, action: { label: 'Open', url: 'javascript:alert(1)' }, links: [{ label: 'Bad', url: 'data:text/html,x' }] })
    expect(out.html).not.toContain('javascript:')
    expect(out.html).not.toContain('data:text')
    expect(out.text).not.toContain('javascript:')
  })

  it('carries the preview line, the language and a dark palette', () => {
    const out = renderEmail(base)
    expect(out.html).toContain('The link works for one hour.')
    expect(out.html).toContain('<html lang="en"')
    expect(out.html).toContain('prefers-color-scheme: dark')
    expect(out.subject).toBe(base.subject)
  })

  it('renders details and a quoted message, keeping line breaks', () => {
    const out = renderEmail({ ...base, action: undefined, details: [{ label: 'Lab', value: 'Maker Lab' }], quote: { attribution: 'Message from the team', text: 'Line one\nLine two' } })
    expect(out.html).toContain('Maker Lab')
    expect(out.html).toContain('Line one<br>Line two')
    expect(out.text).toContain('Lab: Maker Lab')
    expect(out.text).toContain('Line one\nLine two')
  })
})
