'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, LiveRegion, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { LIMITS, MODERATION_ACTION_LABELS, MODERATION_ACTIONS, type ModerationAction } from '@/lib/community/rules'

const DURATIONS: Partial<Record<ModerationAction, { value: string; label: string }[]>> = {
  mute: [
    { value: '24h', label: '24 hours' },
    { value: '7d', label: '7 days' },
  ],
  suspend: [
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
  ],
}

/** One decision on one open report. The reason is required and goes into the audit trail with the action. */
export function DecisionForm({ reportId, targetType }: { reportId: string; targetType: 'post' | 'user' | 'message' }) {
  const router = useRouter()
  const [action, setAction] = useState<ModerationAction | ''>('')
  const [duration, setDuration] = useState('')
  const [reason, setReason] = useState('')
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState<string | undefined>()
  const [durationError, setDurationError] = useState<string | undefined>()
  const [reasonError, setReasonError] = useState<string | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [message, setMessage] = useState('')

  const actions = MODERATION_ACTIONS.filter((a) => targetType === 'post' || (a !== 'hide' && a !== 'remove'))
  const durations = action ? DURATIONS[action] : undefined
  const heavy = action === 'remove' || action === 'suspend'

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (pending) return

    let invalid = false
    if (!action) {
      setActionError('Choose what to do with this report.')
      invalid = true
    } else setActionError(undefined)

    if (durations && !duration) {
      setDurationError('Choose how long this restriction lasts.')
      invalid = true
    } else setDurationError(undefined)

    if (!reason.trim()) {
      setReasonError('Write a short reason for the audit trail.')
      invalid = true
    } else setReasonError(undefined)

    if (invalid) return

    setPending(true)
    setError(undefined)
    const res = await formRequest(`/api/admin/community/reports/${reportId}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, reason, duration: durations ? duration : undefined }),
    })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not save. Try again.')
      return
    }
    setMessage('Decision saved.')
    router.refresh()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4">
      <Field label="Decision" error={actionError}>
        {(field) => (
          <Select
            {...field}
            value={action}
            onChange={(e) => {
              setAction(e.target.value as ModerationAction | '')
              setDuration('')
              if (actionError) setActionError(undefined)
            }}
            required
          >
            <option value="">Choose a decision</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {MODERATION_ACTION_LABELS[a]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {durations && (
        <Field label="How long" error={durationError}>
          {(field) => (
            <Select
              {...field}
              value={duration}
              onChange={(e) => {
                setDuration(e.target.value)
                if (durationError) setDurationError(undefined)
              }}
              required
            >
              <option value="">Choose a length</option>
              {durations.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <Field label="Reason" hint="Written for the audit trail. For a warning, mute or suspension the member also sees it." error={reasonError}>
        {(field) => (
          <Textarea
            {...field}
            value={reason}
            rows={4}
            maxLength={LIMITS.reasonMax}
            onChange={(e) => {
              setReason(e.target.value)
              if (reasonError) setReasonError(undefined)
            }}
            required
          />
        )}
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="submit" variant={heavy ? 'danger' : 'primary'} loading={pending}>
          Save decision
        </Button>
      </div>
      <LiveRegion message={message} />
    </form>
  )
}
