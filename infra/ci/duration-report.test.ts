import { describe, expect, it } from 'vitest'
import { summarise } from '../../tests/support/duration-report'

describe('integration duration summary', () => {
  const timings = [
    { file: '10-a.test.ts', ms: 4_000, state: 'passed' },
    { file: '24-b.test.ts', ms: 91_000, state: 'passed' },
    { file: '90-load.test.ts', ms: 70_000, state: 'passed' },
  ]

  it('lists every file, slowest first, and flags the ones over budget', () => {
    const { markdown, overBudget } = summarise(timings, 60_000)
    expect(overBudget.map((t) => t.file)).toEqual(['24-b.test.ts', '90-load.test.ts'])
    expect(markdown.indexOf('24-b')).toBeLessThan(markdown.indexOf('10-a'))
    expect(markdown).toContain('OVER BUDGET')
  })

  it('honours a per-file override', () => {
    const { overBudget } = summarise(timings, 60_000, { '90-load.test.ts': 120_000 })
    expect(overBudget.map((t) => t.file)).toEqual(['24-b.test.ts'])
  })

  it('reports nothing over budget when everything is fast', () => {
    expect(summarise(timings.slice(0, 1), 60_000).overBudget).toEqual([])
  })
})
