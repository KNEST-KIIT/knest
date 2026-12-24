import { describe, expect, it } from 'vitest'
import { parseReview, weightedTotal } from './ai-review-format'

const rubric = [
  { id: 'impact', name: 'Impact', weight: 60, description: '' },
  { id: 'craft', name: 'Craft', weight: 40, description: '' },
]

describe('parseReview', () => {
  it('reads a clean reply', () => {
    const out = parseReview('{"scores":[{"criterionId":"impact","score":8,"comment":"Clear need."},{"criterionId":"craft","score":6,"comment":"Rough edges."}],"summary":"Solid."}', rubric)
    expect(out).toEqual({ ok: true, summary: 'Solid.', scores: { impact: { score: 8, comment: 'Clear need.' }, craft: { score: 6, comment: 'Rough edges.' } } })
  })

  it('finds the object inside surrounding text or a code fence', () => {
    const out = parseReview('Here you go:\n```json\n{"scores":[{"criterionId":"impact","score":5,"comment":""},{"criterionId":"craft","score":5,"comment":""}],"summary":"ok"}\n```', rubric)
    expect(out.ok).toBe(true)
  })

  it('clamps and rounds marks to whole numbers from 1 to 10', () => {
    const out = parseReview('{"scores":[{"criterionId":"impact","score":99,"comment":"a"},{"criterionId":"craft","score":-3.4,"comment":"b"}],"summary":"x"}', rubric)
    expect(out.ok && [out.scores.impact!.score, out.scores.craft!.score]).toEqual([10, 1])
    const half = parseReview('{"scores":[{"criterionId":"impact","score":7.6,"comment":"a"},{"criterionId":"craft","score":2.2,"comment":"b"}],"summary":"x"}', rubric)
    expect(half.ok && [half.scores.impact!.score, half.scores.craft!.score]).toEqual([8, 2])
  })

  it('ignores criteria it was not asked about and takes the first mark for a repeated one', () => {
    const out = parseReview('{"scores":[{"criterionId":"impact","score":4,"comment":""},{"criterionId":"impact","score":9,"comment":""},{"criterionId":"made-up","score":10,"comment":""},{"criterionId":"craft","score":6,"comment":""}],"summary":"x"}', rubric)
    expect(out.ok && Object.keys(out.scores).sort()).toEqual(['craft', 'impact'])
    expect(out.ok && out.scores.impact!.score).toBe(4)
  })

  it('rejects a reply that misses a criterion, is not JSON, or has the wrong shape', () => {
    expect(parseReview('{"scores":[{"criterionId":"impact","score":8,"comment":""}],"summary":"x"}', rubric).ok).toBe(false)
    expect(parseReview('I think it is good.', rubric).ok).toBe(false)
    expect(parseReview('{"scores":"none","summary":1}', rubric).ok).toBe(false)
    expect(parseReview('{ not json }', rubric).ok).toBe(false)
  })

  it('cuts long comments and summaries instead of storing them whole', () => {
    const long = 'x'.repeat(2000)
    const out = parseReview(`{"scores":[{"criterionId":"impact","score":5,"comment":"${long}"},{"criterionId":"craft","score":5,"comment":""}],"summary":"${long}"}`, rubric)
    expect(out.ok && out.scores.impact!.comment.length).toBe(300)
    expect(out.ok && out.summary.length).toBe(600)
  })
})

describe('weightedTotal', () => {
  it('weights each mark by its criterion on a 100 scale', () => {
    expect(weightedTotal({ impact: { score: 10 }, craft: { score: 10 } }, rubric)).toBe(100)
    expect(weightedTotal({ impact: { score: 8 }, craft: { score: 6 } }, rubric)).toBe(72)
    expect(weightedTotal({ impact: { score: 5 }, craft: { score: 5 } }, rubric)).toBe(50)
  })

  it('counts a missing mark as zero', () => {
    expect(weightedTotal({ impact: { score: 10 } }, rubric)).toBe(60)
  })
})
