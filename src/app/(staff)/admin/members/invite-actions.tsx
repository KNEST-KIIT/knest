'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/** Resend or cancel one open invitation. Resending replaces the link, so the old one stops working. */
export function InviteActions({ id, email }: { id: string; email: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  async function call(action: 'resend' | 'revoke', body?: unknown) {
    setBusy(true)
    setError(null)
    setNotice(null)
    const res = await formRequest(`/api/admin/invites/${id}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not work.')
      return false
    }
    if (action === 'resend') setNotice('Sent again. The previous link no longer works.')
    router.refresh()
    return true
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => call('resend')}>
          Resend
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
          Cancel invitation
        </Button>
      </div>
      {notice && (
        <span role="status" className="text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">
          {notice}
        </span>
      )}
      {error && !confirming && (
        <span role="alert" className="text-[length:var(--text-micro)] text-[var(--color-critical)]">
          {error}
        </span>
      )}
      <ConfirmDialog
        open={confirming}
        title="Cancel this invitation?"
        description={`The link sent to ${email} stops working at once. You can invite them again later.`}
        confirmLabel="Cancel invitation"
        cancelLabel="Keep it"
        tone="danger"
        reason={{ label: 'Reason', hint: 'Recorded in the audit trail.', maxLength: 500 }}
        pending={busy}
        error={confirming ? error : null}
        onConfirm={async ({ reason }) => {
          if (await call('revoke', { reason })) setConfirming(false)
        }}
        onCancel={() => {
          setConfirming(false)
          setError(null)
        }}
      />
    </div>
  )
}
