'use client'

import { formRequest } from '@/lib/form-request'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Field, Textarea } from '@/components/ui'

const LABELS: Record<string, string> = {
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  accepted: 'Accepted',
  rejected: 'Not this time',
  waitlisted: 'Waitlisted',
}

/**
 * Moves an application to its next status. Two texts are written here and they go to different people: the message to
 * the applicant (pre-filled with the standard wording for the chosen decision, edited freely, sent in their notification
 * and e-mail and shown on their application page) and the internal note (staff only, never sent).
 */
export function StatusForm({ applicationId, options, copy }: { applicationId: string; options: string[]; copy: Record<string, string> }) {
  const router = useRouter()
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [messageEdited, setMessageEdited] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const busy = pending || refreshing
  const selectedStatus = options.includes(status) ? status : ''
  const isFinalDecision = selectedStatus === 'accepted' || selectedStatus === 'rejected'

  if (options.length === 0) {
    return <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">This application is in a final state.</p>
  }

  async function submit() {
    if (!selectedStatus) return
    setPending(true)
    setError(null)
    setSuccess(null)
    const res = await formRequest(`/api/admin/applications/${applicationId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: selectedStatus, note: note || undefined, message: message.trim() || undefined }),
    })
    const data = await res.json().catch(() => ({}))
    setPending(false)
    if (!res.ok) {
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
        return
      }
      setError(data.error ?? 'Something went wrong.')
      return
    }
    setSuccess(`Updated to ${LABELS[selectedStatus] ?? selectedStatus}. The applicant has been notified${message.trim() ? ' with your message' : ''}.`)
    setStatus('')
    setNote('')
    setMessage('')
    setMessageEdited(false)
    setConfirming(false)
    startRefresh(() => router.refresh())
  }

  function choose(next: string) {
    setStatus(next)
    setSuccess(null)
    setError(null)
    setConfirming(false)
    // Standard wording for the decision, until the reviewer starts writing their own.
    if (!messageEdited) setMessage(copy[next] ?? '')
  }

  return (
    <div className="flex flex-col gap-4">
      <Field label="Next status" hint="Choose deliberately. The applicant is notified when the status changes.">
        {(field) => (
          <select
            {...field}
            disabled={busy}
            value={selectedStatus}
            onChange={(e) => choose(e.target.value)}
            className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3"
          >
            <option value="" disabled>
              Choose the next status
            </option>
            {options.map((o) => (
              <option key={o} value={o}>
                Move to: {LABELS[o] ?? o}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Message to the applicant" optional hint="The applicant sees this in their notification, their e-mail and on their application page. Edit the wording or clear it. Say what happens next.">
        {(field) => (
          <Textarea
            {...field}
            disabled={busy}
            maxLength={1500}
            rows={5}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value)
              setMessageEdited(true)
            }}
          />
        )}
      </Field>
      <Field label="Internal note" optional hint="Staff only. This note is never included in the applicant's notification.">
        {(field) => <Textarea {...field} disabled={busy} maxLength={2000} placeholder="Optional note (not shown to the applicant)" value={note} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {error && !confirming && (
        <p role="alert" className="text-[length:var(--text-small)] text-[var(--color-critical)]">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-sm text-[var(--color-ink-soft)]">
          {success}
        </p>
      )}
      {error && !confirming && (
        <button type="button" disabled={busy} onClick={() => startRefresh(() => router.refresh())} className="flex min-h-[44px] items-center text-sm underline">
          Refresh current status
        </button>
      )}

      <Button type="button" onClick={() => (isFinalDecision ? setConfirming(true) : submit())} disabled={!selectedStatus || busy} loading={busy && !confirming} className="min-h-11">
        {isFinalDecision ? `Review and confirm ${LABELS[selectedStatus] ?? selectedStatus}` : 'Update status'}
      </Button>

      <ConfirmDialog
        open={confirming}
        title={`Confirm decision: ${LABELS[selectedStatus] ?? selectedStatus}`}
        description="This is a final decision for this application and cannot be moved back. The applicant is notified at once."
        confirmLabel={`Yes, confirm ${LABELS[selectedStatus] ?? selectedStatus}`}
        tone={selectedStatus === 'rejected' ? 'danger' : 'primary'}
        pending={pending}
        error={confirming ? error : null}
        onConfirm={() => void submit()}
        onCancel={() => {
          setConfirming(false)
          setError(null)
        }}
      >
        <div className="rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] p-3 text-sm">
          <p className="font-medium">What the applicant will read</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[var(--color-ink-soft)]">{message.trim() || 'No message from you. They will see the standard status update only.'}</p>
        </div>
      </ConfirmDialog>
    </div>
  )
}
