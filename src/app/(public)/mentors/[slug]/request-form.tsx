'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ButtonLink, Field, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { MENTOR_REQUEST_LIMITS } from '@/lib/mentors/requests'

/**
 * Ask this mentor for an introduction. The mentor answers within 14 days and the KNEST team sees the request.
 * Success replaces the form with what happens next and a link to follow the request, never a bare toast.
 */
export function RequestForm({ slug, mentorName, needs, defaultNeed }: { slug: string; mentorName: string; needs: { value: string; label: string }[]; defaultNeed: string }) {
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const form = new FormData(event.currentTarget)
      const res = await formRequest('/api/mentors/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, need: form.get('need'), message: form.get('message') }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data?.error ?? 'That did not go through. Try again.')
        return
      }
      setSent(true)
    } catch {
      setError('Could not send your request right now. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  if (sent) {
    return (
      <div role="status" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4">
        <h3 className="font-[family-name:var(--font-display)] text-xl font-bold text-[var(--color-ink)]">Request sent to {mentorName}</h3>
        <p className="mt-2 max-w-[60ch] text-[var(--color-ink-soft)]">
          {mentorName} has {MENTOR_REQUEST_LIMITS.expiryDays} days to answer. You will get a notification either way, and the KNEST team can see the request. If they accept, the team emails you both to arrange the introduction.
        </p>
        <p className="mt-4">
          <ButtonLink href="/dashboard/mentor-requests" variant="secondary">
            Follow your requests
          </ButtonLink>
        </p>
      </div>
    )
  }

  return (
    <form method="post" onSubmit={onSubmit} noValidate aria-busy={pending} className="flex flex-col gap-5">
      <Field label="What do you need help with?" optional>
        {(props) => (
          <Select {...props} name="need" defaultValue={defaultNeed}>
            <option value="">Not sure yet</option>
            {needs.map((n) => (
              <option key={n.value} value={n.value}>
                {n.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={`Tell ${mentorName} what you are working on`} hint={`${MENTOR_REQUEST_LIMITS.messageMin} to ${MENTOR_REQUEST_LIMITS.messageMax} characters. Say what you are building and what you want to ask.`} error={error ?? undefined}>
        {(props) => <Textarea {...props} name="message" required minLength={MENTOR_REQUEST_LIMITS.messageMin} maxLength={MENTOR_REQUEST_LIMITS.messageMax} rows={5} />}
      </Field>
      <div>
        <Button type="submit" loading={pending}>
          Ask for an introduction
        </Button>
      </div>
    </form>
  )
}
