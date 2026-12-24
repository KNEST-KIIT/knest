'use client'

import { useState } from 'react'
import { Alert, Button, ButtonLink } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

/** Accepts the invitation. The role ends the person's sessions, so the next step is to log in again. */
export function AcceptInvite({ token, roleLabel }: { token: string; roleLabel: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function accept() {
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/invites/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not work. Try again.')
      return
    }
    setDone(true)
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <Alert tone="success">The {roleLabel} role is now on your account.</Alert>
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">For your security you have been signed out. Log in again to open the admin console and set up your second sign-in step.</p>
        <div>
          <ButtonLink href="/login?next=%2Fadmin%2Foverview">Log in</ButtonLink>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="button" loading={busy} onClick={accept}>
          Accept and join as {roleLabel}
        </Button>
      </div>
    </div>
  )
}
