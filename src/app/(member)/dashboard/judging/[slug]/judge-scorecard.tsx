'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, ConfirmDialog, ExternalLink } from '@/components/ui'
import { submitJudgeScores } from '@/server/hackathons/actions'
import { Icon } from '@/components/ui/icon'

type Criterion = {
  id: string
  name: string
  weight: number
  description: string
}

type Assignment = {
  submissionId: string
  submission: {
    id: string
    projectTitle: string
    tagline: string
    description: string
    repoUrl: string | null
    demoUrl: string | null
    videoUrl: string | null
    techStack: string[]
    team: { id: string; name: string }
    scores: { criterionId: string; score: number; notes: string | null }[]
  }
}

// A criterion nobody has moved yet reads, totals and submits as this value. Display, total and submission
// must all use it, or the page shows one score and records another.
const DEFAULT_SCORE = 5

function initialScoresFor(assignment: Assignment | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  if (!assignment) return out
  for (const s of assignment.submission.scores) {
    out[s.criterionId] = s.score
  }
  return out
}

function initialNotesFor(assignment: Assignment | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!assignment) return out
  for (const s of assignment.submission.scores) {
    if (s.notes) out[s.criterionId] = s.notes
  }
  return out
}

export function JudgeScorecard({
  hackathonId,
  criteria,
  assignments,
  judgingOpen,
}: {
  hackathonId: string
  criteria: Criterion[]
  assignments: Assignment[]
  /** The server only accepts scores while the hackathon is in its judging phase. */
  judgingOpen: boolean
}) {
  const router = useRouter()
  const [selectedSubId, setSelectedSubId] = useState<string>(assignments[0]?.submissionId ?? '')
  const activeAssignment = assignments.find((a) => a.submissionId === selectedSubId)

  const [scores, setScores] = useState<Record<string, number>>(() => initialScoresFor(activeAssignment))
  const [notes, setNotes] = useState<Record<string, string>>(() => initialNotesFor(activeAssignment))
  const [dirty, setDirty] = useState(false)
  const [pendingSwitchId, setPendingSwitchId] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!dirty || !judgingOpen) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, judgingOpen])

  function applySelectSubmission(subId: string) {
    setSelectedSubId(subId)
    const target = assignments.find((a) => a.submissionId === subId)
    setScores(initialScoresFor(target))
    setNotes(initialNotesFor(target))
    setDirty(false)
    setSuccess(null)
    setError(null)
  }

  function handleSelectSubmission(subId: string) {
    if (subId === selectedSubId || saving) return
    if (dirty && judgingOpen) {
      setPendingSwitchId(subId)
      return
    }
    applySelectSubmission(subId)
  }

  // Calculate live weighted score (normalized out of 100)
  let weightedTotal = 0
  for (const c of criteria) {
    const scoreVal = scores[c.id] ?? DEFAULT_SCORE
    weightedTotal += (scoreVal * c.weight) / 10
  }
  const roundedTotal = Math.round(weightedTotal * 10) / 10

  async function handleSaveScores() {
    if (saving || !judgingOpen) return
    setSaving(true)
    setError(null)
    setSuccess(null)

    const payload = criteria.map((c) => ({
      criterionId: c.id,
      score: scores[c.id] ?? DEFAULT_SCORE,
      notes: notes[c.id] || undefined,
    }))

    let res: Awaited<ReturnType<typeof submitJudgeScores>>
    try {
      res = await submitJudgeScores(hackathonId, selectedSubId, payload)
    } catch {
      setSaving(false)
      setError('Your scores could not be saved. Check your connection and sign-in, then press Save again. What you entered is still on this page.')
      return
    }
    setSaving(false)

    if (res.ok) {
      setDirty(false)
      setSuccess('Evaluation scores recorded!')
      router.refresh()
    } else {
      setError(res.error)
    }
  }

  if (assignments.length === 0) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-8 text-center">
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          You currently have no submissions assigned in your judging queue.
        </p>
      </div>
    )
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Column: Assigned Queue */}
      <div className="flex flex-col gap-3 lg:col-span-4">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
          Assigned Submissions ({assignments.length})
        </h3>

        <div className="flex flex-col gap-2" role="list" aria-label="Assigned submissions">
          {assignments.map((a) => {
            const isSelected = a.submissionId === selectedSubId
            const isScored = a.submission.scores.length > 0

            return (
              <button
                key={a.submissionId}
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => handleSelectSubmission(a.submissionId)}
                className={`flex min-h-[44px] flex-col rounded-[var(--radius-lg)] border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[var(--color-signal)] bg-[var(--color-paper-raised)] shadow-[var(--shadow-raised)]'
                    : 'border-[var(--color-line)] bg-[var(--color-paper-soft)]/40 hover:bg-[var(--color-paper-raised)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[length:var(--text-small)] text-[var(--color-ink)]">
                    {a.submission.projectTitle || 'Untitled Project'}
                  </span>
                  {isScored ? (
                    <span className="inline-flex items-center gap-1 text-[length:var(--text-micro)] font-bold text-[var(--color-positive)]">
                      <Icon name="check" className="size-[0.875rem]" /> Scored
                    </span>
                  ) : (
                    <span className="text-[length:var(--text-micro)] font-medium text-[var(--color-ink-muted)]">Pending</span>
                  )}
                </div>
                <p className="mt-1 truncate text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">
                  Team: {a.submission.team.name}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right Column: Active Scorecard & Project Details */}
      <div className="flex flex-col gap-6 lg:col-span-8">
        {activeAssignment && (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-6 shadow-[var(--shadow-raised)]">
            {/* Project Overview */}
            <div className="border-b border-[var(--color-line)] pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[length:var(--text-small)] font-semibold text-[var(--color-signal)]">
                  Team: {activeAssignment.submission.team.name}
                </span>
                <span className="font-mono text-[length:var(--text-small)] font-bold tabular-nums text-[var(--color-ink)]">
                  Score: {roundedTotal} / 100
                </span>
              </div>

              <h2 className="mt-2 font-[family-name:var(--font-display)] text-xl font-bold text-[var(--color-ink)]">
                {activeAssignment.submission.projectTitle}
              </h2>
              <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                {activeAssignment.submission.tagline}
              </p>

              {activeAssignment.submission.description && (
                <p className="mt-3 whitespace-pre-line text-[length:var(--text-small)] leading-relaxed text-[var(--color-ink-muted)]">
                  {activeAssignment.submission.description}
                </p>
              )}

              {/* Resource Links */}
              <div className="mt-4 flex flex-wrap gap-4 text-[length:var(--text-small)]">
                {activeAssignment.submission.repoUrl && (
                  <ExternalLink href={activeAssignment.submission.repoUrl} className="font-semibold text-[var(--color-signal)]">
                    GitHub Repository
                  </ExternalLink>
                )}
                {activeAssignment.submission.demoUrl && (
                  <ExternalLink href={activeAssignment.submission.demoUrl} className="font-semibold text-[var(--color-signal)]">
                    Live Demo
                  </ExternalLink>
                )}
                {activeAssignment.submission.videoUrl && (
                  <ExternalLink href={activeAssignment.submission.videoUrl} className="font-semibold text-[var(--color-signal)]">
                    Demo Video
                  </ExternalLink>
                )}
              </div>
            </div>

            {/* Rubric Evaluation Sliders */}
            <div className="mt-6 flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
                  Rubric Criteria Evaluation
                </h3>
                {dirty && judgingOpen && (
                  <span className="text-[length:var(--text-micro)] font-semibold text-[var(--color-caution)]">
                    Unsaved changes
                  </span>
                )}
              </div>

              {criteria.map((crit) => {
                const currentScore = scores[crit.id] ?? DEFAULT_SCORE

                return (
                  <div
                    key={crit.id}
                    className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/30 p-3 sm:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[length:var(--text-small)] font-semibold text-[var(--color-ink)]">
                          {crit.name}
                        </span>
                        <span className="ml-2 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                          (Weight: {crit.weight}%)
                        </span>
                      </div>
                      <span className="font-mono text-[length:var(--text-small)] font-bold tabular-nums text-[var(--color-signal)]">
                        {currentScore} / 10
                      </span>
                    </div>

                    <p className="mt-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                      {crit.description}
                    </p>

                    <div className="mt-3 flex items-center gap-3">
                      <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">1</span>
                      <input
                        type="range"
                        aria-label={`${crit.name} score, 1 to 10`}
                        disabled={!judgingOpen}
                        min="1"
                        max="10"
                        step="1"
                        value={currentScore}
                        onChange={(e) => {
                          setScores({ ...scores, [crit.id]: Number(e.target.value) })
                          setDirty(true)
                        }}
                        className="w-full cursor-pointer accent-[var(--color-signal)]"
                      />
                      <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">10</span>
                    </div>

                    <div className="mt-3">
                      <input
                        aria-label={`Notes for ${crit.name}`}
                        placeholder="Optional feedback or notes for this criterion…"
                        maxLength={2000}
                        disabled={!judgingOpen}
                        value={notes[crit.id] ?? ''}
                        onChange={(e) => {
                          setNotes({ ...notes, [crit.id]: e.target.value })
                          setDirty(true)
                        }}
                        className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 py-1.5 text-[length:var(--text-small)] text-[var(--color-ink)]"
                      />
                    </div>
                  </div>
                )
              })}

              {error && <Alert tone="error">{error}</Alert>}
              {success && <Alert tone="success">{success}</Alert>}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-4">
                <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                  {judgingOpen
                    ? 'Weights calculate total contribution automatically.'
                    : 'Scoring is closed: this hackathon is not in its judging phase.'}
                </span>

                <Button onClick={handleSaveScores} loading={saving} disabled={!judgingOpen} size="sm">
                  {saving ? 'Recording…' : 'Submit scorecard'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingSwitchId !== null}
        title="Discard unsaved scorecard changes?"
        description="You changed scores or notes on this submission without submitting. Switching now will discard those edits."
        confirmLabel="Discard and switch"
        tone="danger"
        onConfirm={() => {
          const next = pendingSwitchId
          setPendingSwitchId(null)
          if (next) applySelectSubmission(next)
        }}
        onCancel={() => setPendingSwitchId(null)}
      />
    </div>
  )
}
