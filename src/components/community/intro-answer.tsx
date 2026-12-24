'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, LiveRegion } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

type Action = 'accept' | 'decline' | 'withdraw'

/** Accept or decline an intro you received, or withdraw one you sent. */
export function IntroAnswer({ id, name, mode }: { id: string; name: string; mode: 'incoming' | 'sent' }) {
  const router = useRouter()
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  async function run(action: Action) {
    setBusy(action)
    setError(null)
    const res = await formRequest(`/api/community/intros/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setBusy(null)
    if (!res.ok) {
      setError(data?.error ?? 'That did not save. Try again.')
      return
    }
    setMessage(action === 'accept' ? `Connected with ${name}.` : action === 'decline' ? 'Intro declined.' : 'Intro withdrawn.')
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        {mode === 'incoming' ? (
          <>
            <Button size="sm" loading={busy === 'accept'} onClick={() => run('accept')} aria-label={`Accept intro from ${name}`}>
              Accept
            </Button>
            <Button size="sm" variant="secondary" loading={busy === 'decline'} onClick={() => run('decline')} aria-label={`Decline intro from ${name}`}>
              Decline
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" loading={busy === 'withdraw'} onClick={() => run('withdraw')} aria-label={`Withdraw intro to ${name}`}>
            Withdraw
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
      <LiveRegion message={message} />
    </div>
  )
}
