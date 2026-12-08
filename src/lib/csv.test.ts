import { describe, expect, it } from 'vitest'
import { csvCell, csvHeaders, toCsv } from './csv'

describe('csvCell', () => {
  it('neutralises cells a spreadsheet would run as a formula', () => {
    for (const lead of ['=', '+', '-', '@']) expect(csvCell(`${lead}1+1`)).toBe(`'${lead}1+1`)
    expect(csvCell('\tcmd')).toBe("'\tcmd")
  })
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines')).toBe('"two\nlines"')
  })
  it('writes empty values as nothing and dates as ISO text', () => {
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
    expect(csvCell(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z')
    expect(csvCell(0)).toBe('0')
    expect(csvCell(false)).toBe('false')
  })
})

describe('toCsv and csvHeaders', () => {
  it('joins rows with CRLF and ends with one', () => {
    expect(toCsv([['a', 1], ['=x', null]])).toBe("a,1\r\n'=x,\r\n")
  })
  it('marks a download private and attachment-only, with a safe filename', () => {
    const headers = csvHeaders('export "x"/../y.csv')
    expect(headers['cache-control']).toBe('private, no-store')
    expect(headers['content-disposition']).toBe('attachment; filename="export__x__.._y.csv"')
  })
})
