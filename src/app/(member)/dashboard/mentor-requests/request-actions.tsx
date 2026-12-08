'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Field, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

type Action = 'accept' | 'decline' | 'withdraw'

/**
 * Answer or withdraw one request. The mentor may add a short note; accepting and declining use the same
 * field. A failed call is said out loud in a live region and leaves the buttons usable.
 */
export function RequestActions({ id, role }: { id: string; role: 'mentor' | 'requester' }) {
  const router = useRouter()
  const [pending, setPending] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState('')

  async function send(action: Action) {
    if (pending !== null) return
    setPending(action)
    setError(null)
    const res = await formRequest(`/api/mentors/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, note: role === 'mentor' ? note : undefined }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data?.error ?? 'That did not go through. Try again.')
      setPending(null)
      return
    }
    router.refresh()
    setPending(null)
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      {role === 'mentor' && (
        <Field label="A note for them (optional)" hint="Shown to the person who asked. Keep it short.">
          {(props) => <Textarea {...props} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={400} />}
        </Field>
      )}
      <div className="flex flex-wrap gap-3">
        {role === 'mentor' ? (
          <>
            <Button size="sm" onClick={() => send('accept')} aria-busy={pending === 'accept'} disabled={pending !== null && pending !== 'accept'}>
              Accept
            </Button>
            <Button size="sm" variant="secondary" onClick={() => send('decline')} aria-busy={pending === 'decline'} disabled={pending !== null && pending !== 'decline'}>
              Decline
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => send('withdraw')} aria-busy={pending === 'withdraw'} disabled={pending !== null && pending !== 'withdraw'}>
            Withdraw request
          </Button>
        )}
      </div>
      <p role="status" aria-live="polite" className="text-[length:var(--text-small)] text-[var(--color-critical)]">
        {error}
      </p>
    </div>
  )
}
