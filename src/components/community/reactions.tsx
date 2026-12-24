'use client'

import { useState } from 'react'
import { LiveRegion } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { cn } from '@/lib/cn'
import { REACTION_KINDS, REACTION_LABELS, type ReactionKind } from '@/lib/community/rules'
import { REACTION_ICONS } from './icons'

type Summary = Record<ReactionKind, { count: number; mine: boolean }>

/**
 * Four quiet reactions, each an icon plus a word. A button shows as pressed only once the server has confirmed
 * it, and the totals it shows are the server's own. There is no leaderboard and no total across kinds.
 */
export function Reactions({ postId, initial }: { postId: string; initial: Summary }) {
  const [summary, setSummary] = useState<Summary>(initial)
  const [busy, setBusy] = useState<ReactionKind | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function toggle(kind: ReactionKind) {
    if (busy) return
    setBusy(kind)
    setError(null)
    const on = !summary[kind].mine
    const res = await formRequest(on ? `/api/community/posts/${postId}/reactions` : `/api/community/posts/${postId}/reactions?kind=${kind}`, {
      method: on ? 'PUT' : 'DELETE',
      headers: on ? { 'content-type': 'application/json' } : undefined,
      body: on ? JSON.stringify({ kind }) : undefined,
    })
    const data = (await res.json().catch(() => null)) as { reactions?: Summary; error?: string } | null
    setBusy(null)
    if (!res.ok || !data?.reactions) {
      setError(data?.error ?? 'That did not save. Try again.')
      return
    }
    setSummary(data.reactions)
    setMessage(`${REACTION_LABELS[kind]} ${on ? 'added' : 'removed'}.`)
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Reactions">
        {REACTION_KINDS.map((kind) => {
          const Icon = REACTION_ICONS[kind]
          const { count, mine } = summary[kind]
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={mine}
              aria-busy={busy === kind || undefined}
              onClick={() => toggle(kind)}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-md)] border px-2 text-[length:var(--text-small)] font-medium',
                'transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)] focus-visible:ring-offset-2',
                mine
                  ? 'border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--color-signal-deep)]'
                  : 'border-[var(--color-line-strong)] bg-white text-[var(--color-ink)] hover:border-[var(--color-ink)]',
              )}
            >
              <Icon />
              <span>{REACTION_LABELS[kind]}</span>
              {count > 0 && <span className="text-[var(--color-ink-muted)]">{count}</span>}
              {mine && <span className="sr-only">(you reacted)</span>}
            </button>
          )
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
      <LiveRegion message={message} />
    </div>
  )
}
