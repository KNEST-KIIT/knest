import { describe, expect, it } from 'vitest'
import { cardFileName, classOf, clip, contactCard, displayLink, fitFontSize, initialsOf, wrapLines } from './layout'

/** Every character is 10 units wide, so widths are easy to reason about. */
const tenPerChar = (text: string) => text.length * 10

describe('initialsOf', () => {
  it('takes the first and last name', () => expect(initialsOf('  anand kumar sharma ')).toBe('AS'))
  it('copes with one name and with none', () => {
    expect(initialsOf('Priya')).toBe('P')
    expect(initialsOf('')).toBe('KB')
  })
})

describe('wrapLines', () => {
  it('keeps short text on one line', () => expect(wrapLines(tenPerChar, 'Build things', 200, 3)).toEqual(['Build things']))
  it('wraps at word boundaries', () => expect(wrapLines(tenPerChar, 'aaa bbb ccc ddd', 70, 4)).toEqual(['aaa bbb', 'ccc ddd']))
  it('ends the last allowed line with an ellipsis when text is cut', () => {
    const lines = wrapLines(tenPerChar, 'one two three four five six seven', 80, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1]!.endsWith('…')).toBe(true)
    expect(lines.every((line) => tenPerChar(line) <= 80)).toBe(true)
  })
  it('shortens one word that is wider than the line', () => {
    const lines = wrapLines(tenPerChar, 'supercalifragilistic', 100, 2)
    expect(tenPerChar(lines[0]!)).toBeLessThanOrEqual(100)
    expect(lines[0]!.endsWith('…')).toBe(true)
  })
  it('returns nothing for empty text', () => expect(wrapLines(tenPerChar, '   ', 100, 2)).toEqual([]))
})

describe('clip', () => {
  it('leaves text that fits', () => expect(clip(tenPerChar, 'abc', 100)).toBe('abc'))
  it('cuts to fit with an ellipsis', () => expect(tenPerChar(clip(tenPerChar, 'abcdefghijklmnop', 60))).toBeLessThanOrEqual(60))
})

describe('fitFontSize', () => {
  const at = (size: number) => (text: string) => text.length * size
  it('uses the biggest size that fits', () => expect(fitFontSize(at, 'Ada Lovelace', 400, 1, 60, 20)).toBe(32))
  it('falls back to the minimum for a very long name', () => expect(fitFontSize(at, 'x'.repeat(80), 100, 1, 60, 20)).toBe(20))
})

describe('displayLink', () => {
  it('drops the scheme, www and trailing slash', () => expect(displayLink('https://www.linkedin.com/in/ada/')).toBe('linkedin.com/in/ada'))
  it('shows only the host for a bare site', () => expect(displayLink('https://ada.dev/')).toBe('ada.dev'))
  it('refuses anything that is not a web address', () => {
    expect(displayLink('javascript:alert(1)')).toBeNull()
    expect(displayLink('not a url')).toBeNull()
  })
})

describe('cardFileName and classOf', () => {
  it('makes a safe file name', () => expect(cardFileName('Ada  O\'Neil / Lovelace', 'front')).toBe('knest-builder-card-ada-o-neil-lovelace-front.png'))
  it('has a fallback for a name with no letters', () => expect(cardFileName('!!!', 'back')).toBe('knest-builder-card-member-back.png'))
  it('states the class year only when known', () => {
    expect(classOf(2027)).toBe('Class of 2027')
    expect(classOf(null)).toBeNull()
  })
})

describe('contactCard', () => {
  const base = { name: 'Ada Lovelace', role: 'Student Builder', school: 'School of Computer Engineering', skills: ['Python', 'Robotics'], linkedinUrl: 'https://www.linkedin.com/in/ada', websiteUrl: '' }
  it('is a vCard with the name, school and links the member entered', () => {
    const card = contactCard(base)
    expect(card).toContain('BEGIN:VCARD')
    expect(card).toContain('FN:Ada Lovelace')
    expect(card).toContain('ORG:School of Computer Engineering')
    expect(card).toContain('URL:https://www.linkedin.com/in/ada')
    expect(card).toContain('NOTE:Python\\, Robotics')
    expect(card.endsWith('END:VCARD')).toBe(true)
  })
  it('never carries an e-mail address or phone number', () => {
    expect(contactCard(base)).not.toMatch(/EMAIL|TEL|@/)
  })
  it('escapes characters that would break the card and rejects unsafe links', () => {
    const card = contactCard({ ...base, name: 'Ada; Countess,\nof Lovelace', websiteUrl: 'javascript:alert(1)' })
    expect(card).toContain('FN:Ada\\; Countess\\,\\nof Lovelace')
    expect(card).not.toContain('javascript')
  })
  it('stays short enough to scan, dropping the notes first', () => {
    const card = contactCard({ ...base, skills: Array.from({ length: 5 }, () => 'x'.repeat(120)) })
    expect(card.length).toBeLessThanOrEqual(380)
    expect(card).not.toContain('NOTE')
  })
})
