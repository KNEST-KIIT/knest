'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, LiveRegion } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

/** Shows or hides the member's own card. Withdrawing takes effect at once. */
export function CardSwitch({ initial }: { initial: boolean }) {
  const router = useRouter()
  const [on, setOn] = useState(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  async function toggle() {
    setPending(true)
    setError(null)
    const res = await formRequest('/api/community/me', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cardConsent: !on }) })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not save. Try again.')
      return
    }
    setOn(!on)
    setMessage(!on ? 'Your card is now shown in the directory.' : 'Your card is now hidden from the directory.')
    router.refresh()
  }

  return (
    <div>
      <p className="text-[var(--color-ink-soft)]">{on ? 'Your card is shown to other members. It never includes your email.' : 'Your card is hidden. You can still read and post.'}</p>
      <Button variant="secondary" className="mt-2" loading={pending} onClick={toggle}>
        {on ? 'Hide my card' : 'Show my card'}
      </Button>
      {error && (
        <p role="alert" className="mt-1 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
      <LiveRegion message={message} />
    </div>
  )
}

/** Lifts one of the caller's own blocks. */
export function UnblockButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function unblock() {
    setPending(true)
    setError(null)
    const res = await formRequest(`/api/community/blocks/${userId}`, { method: 'DELETE' })
    setPending(false)
    if (!res.ok) {
      setError('That did not save. Try again.')
      return
    }
    router.refresh()
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button variant="secondary" size="sm" loading={pending} onClick={unblock} aria-label={`Unblock ${name}`}>
        Unblock
      </Button>
      {error && (
        <span role="alert" className="text-[length:var(--text-small)] text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </span>
  )
}
