'use client'

import { useState } from 'react'
import { toggleCommunityVote } from '@/server/hackathons/actions'
import { safely } from '@/lib/safe-action'

/** A heart that fills when the project is voted for. Drawn inline so it follows the text colour. */
function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  )
}

export function HackathonVoteButton({
  hackathonId,
  submissionId,
  initialCount,
  initialVoted,
  enabled,
}: {
  hackathonId: string
  submissionId: string
  initialCount: number
  initialVoted: boolean
  enabled: boolean
}) {
  const [count, setCount] = useState(initialCount)
  const [voted, setVoted] = useState(initialVoted)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleToggle() {
    if (!enabled || loading) return
    setLoading(true)
    setError(null)

    // Everyone else's votes: this figure does not depend on which way the click goes.
    const others = voted ? Math.max(0, count - 1) : count

    // Optimistic update
    const nextVoted = !voted
    setVoted(nextVoted)
    setCount(others + (nextVoted ? 1 : 0))

    const res = await safely(() => toggleCommunityVote(hackathonId, submissionId))
    setLoading(false)

    if (!res.ok) {
      // Revert on failure
      setVoted(voted)
      setCount(count)
      setError(res.error)
      return
    }
    // The server decides: a vote that already existed is removed, whatever this page believed.
    const settled = typeof res.voted === 'boolean' ? res.voted : nextVoted
    setVoted(settled)
    setCount(others + (settled ? 1 : 0))
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleToggle}
        disabled={!enabled}
        aria-busy={loading}
        aria-pressed={voted}
        aria-label={`Upvote project, ${count} ${count === 1 ? 'vote' : 'votes'}`}
        className={`inline-flex min-h-6 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
          voted
            ? 'bg-[var(--color-signal-wash)] text-[var(--color-signal)] ring-1 ring-[var(--color-signal)]'
            : 'bg-[var(--color-paper-soft)]/60 text-[var(--color-ink-muted)] hover:bg-[var(--color-paper-soft)] hover:text-[var(--color-ink)]'
        }`}
      >
        <HeartIcon filled={voted} />
        <span>{count}</span>
      </button>
      {error && (
        <span role="alert" className="max-w-48 text-right text-[length:var(--text-micro)] text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </span>
  )
}
