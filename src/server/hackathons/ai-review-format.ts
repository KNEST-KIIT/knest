/**
 * The shape of an AI review and how to trust it: pulling the JSON out of a reply, checking it against the
 * hackathon's rubric, clamping every mark to a whole number from 1 to 10, and totalling it on the same scale the
 * judges' ranking uses. Pure, so it is unit-tested without a provider.
 */

export type RubricCriterion = { id: string; name: string; weight: number; description: string }
export type ReviewScores = Record<string, { score: number; comment: string }>

export function parseReview(text: string, criteria: RubricCriterion[]): { ok: true; scores: ReviewScores; summary: string } | { ok: false; error: string } {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { ok: false, error: 'The AI reply was not in the expected form.' }
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { ok: false, error: 'The AI reply was not in the expected form.' }
  }
  const body = parsed as { scores?: unknown; summary?: unknown }
  if (!Array.isArray(body.scores) || typeof body.summary !== 'string') return { ok: false, error: 'The AI reply was not in the expected form.' }
  const known = new Set(criteria.map((c) => c.id))
  const scores: ReviewScores = {}
  for (const row of body.scores as { criterionId?: unknown; score?: unknown; comment?: unknown }[]) {
    if (typeof row?.criterionId !== 'string' || !known.has(row.criterionId) || scores[row.criterionId]) continue
    const raw = Number(row.score)
    if (!Number.isFinite(raw)) continue
    scores[row.criterionId] = { score: Math.min(10, Math.max(1, Math.round(raw))), comment: typeof row.comment === 'string' ? row.comment.trim().slice(0, 300) : '' }
  }
  if (criteria.some((c) => !scores[c.id])) return { ok: false, error: 'The AI did not mark every criterion. Try again.' }
  return { ok: true, scores, summary: body.summary.trim().slice(0, 600) }
}

/** The weighted total on the same 0 to 100 scale the judges' ranking uses. */
export function weightedTotal(scores: Record<string, { score: number }>, criteria: { id: string; weight: number }[]): number {
  const total = criteria.reduce((sum, c) => sum + ((scores[c.id]?.score ?? 0) * c.weight) / 10, 0)
  return Math.round(total * 10) / 10
}
