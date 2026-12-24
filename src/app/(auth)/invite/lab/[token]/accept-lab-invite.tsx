'use client'

import { useState } from 'react'
import { Alert, Button, ButtonLink } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

/** Joins the lab. Unlike a staff role, this does not end the person's session, so they can go straight to the console. */
export function AcceptLabInvite({ token, labName }: { token: string; labName: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slug, setSlug] = useState<string | null>(null)

  async function accept() {
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/lab-invites/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not work. Try again.')
    setSlug(data.slug)
  }

  if (slug) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <Alert tone="success">You now run {labName}.</Alert>
        <div>
          <ButtonLink href={`/dashboard/lab-staff/${slug}`}>Open the lab console</ButtonLink>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="button" loading={busy} onClick={accept}>
          Accept and join {labName}
        </Button>
      </div>
    </div>
  )
}
