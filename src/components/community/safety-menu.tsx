'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Field, LiveRegion, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { LIMITS, REPORT_REASONS, REPORT_REASON_LABELS } from '@/lib/community/rules'
import { EllipsisIcon } from './icons'

type Props = {
  targetType: 'post' | 'user' | 'message'
  targetId: string
  /** The member behind the post or card. Null for a former member. */
  memberId: string | null
  memberName: string
  /** The caller wrote this post: offer delete instead of report and block. */
  mine?: boolean
}

/**
 * Report, block and delete, behind one disclosure. A native details element gives keyboard and screen-reader
 * behaviour for free; Escape closes it and returns focus to the button. Every result is spoken and shown.
 */
export function SafetyMenu({ targetType, targetId, memberId, memberName, mine }: Props) {
  const router = useRouter()
  const details = useRef<HTMLDetailsElement>(null)
  const summary = useRef<HTMLElement>(null)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<'report' | 'block' | 'delete' | null>(null)
  const [error, setError] = useState<string | undefined>()
  const [done, setDone] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  function close() {
    if (details.current) details.current.open = false
    summary.current?.focus()
  }

  async function send(kind: 'report' | 'block' | 'delete') {
    if (busy) return
    setBusy(kind)
    setError(undefined)
    const res =
      kind === 'report'
        ? await formRequest('/api/community/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ targetType, targetId, reason, note: note || undefined }) })
        : kind === 'block'
          ? await formRequest(`/api/community/blocks/${memberId}`, { method: 'PUT' })
          : await formRequest(`/api/community/posts/${targetId}`, { method: 'DELETE' })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setBusy(null)
    if (!res.ok) {
      setError(data?.error ?? 'That did not go through. Try again.')
      return
    }
    setDone(kind === 'report' ? `Report sent. Thank you. A moderator will look at it.${targetType === 'message' ? ' This conversation is now closed.' : ''}` : kind === 'block' ? `${memberName} is blocked. You will not see each other’s posts, and any shared conversation is closed.` : 'Post deleted.')
    setReason('')
    setNote('')
    setConfirmDelete(false)
    if (kind !== 'report' || targetType === 'message') router.refresh()
  }

  return (
    <details
      ref={details}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <summary
        ref={summary}
        aria-label={`More actions for ${targetType === 'post' ? 'this post' : targetType === 'message' ? 'this message' : memberName}`}
        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer list-none items-center justify-center rounded-[var(--radius-md)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal)] [&::-webkit-details-marker]:hidden"
      >
        <EllipsisIcon className="size-[1.25rem]" />
      </summary>
      <div className="absolute right-0 z-10 mt-1 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 shadow-[var(--shadow-floating)]">
        {done ? (
          <p role="status" className="text-[length:var(--text-small)]">
            {done}
          </p>
        ) : mine ? (
          confirmDelete ? (
            <div className="flex flex-col gap-2">
              <p className="text-[length:var(--text-small)]">Delete this post? The words are removed and this cannot be undone.</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="danger" loading={busy === 'delete'} onClick={() => send('delete')}>
                  Delete post
                </Button>
                <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
              Delete this post
            </Button>
          )
        ) : (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-medium">Report {targetType === 'post' ? 'this post' : targetType === 'message' ? 'this message' : memberName}</legend>
              <Field label="Reason" error={error}>
                {(field) => (
                  <Select {...field} value={reason} onChange={(e) => setReason(e.target.value)} required>
                    <option value="">Choose a reason</option>
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {REPORT_REASON_LABELS[r]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Anything we should know" optional>
                {(field) => <Textarea {...field} value={note} rows={3} maxLength={LIMITS.noteMax} onChange={(e) => setNote(e.target.value)} />}
              </Field>
              <Button loading={busy === 'report'} onClick={() => send('report')} disabled={false}>
                Send report
              </Button>
            </fieldset>
            {memberId && (
              <div className="border-t border-[var(--color-line)] pt-3">
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">Blocking hides each of you from the other. They are not told.</p>
                <Button variant="secondary" className="mt-2" loading={busy === 'block'} onClick={() => send('block')}>
                  Block {memberName}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      <LiveRegion message={done} />
    </details>
  )
}
