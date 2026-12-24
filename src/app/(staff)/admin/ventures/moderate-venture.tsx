'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

/** Take a student's page down, with a reason the owner is shown, or put it back. */
export function ModerateVenture({ id, name, takenDown }: { id: string; name: string; takenDown: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(reason: string) {
    setBusy(true)
    setError(null)
    const res = await formRequest(`/api/admin/ventures/${id}/moderate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ takeDown: !takenDown, reason }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <Button type="button" size="sm" variant={takenDown ? 'secondary' : 'ghost'} onClick={() => setOpen(true)}>
        {takenDown ? 'Reinstate' : 'Take down'}
      </Button>
      <ConfirmDialog
        open={open}
        title={takenDown ? 'Reinstate this page?' : 'Take this page down?'}
        description={takenDown ? `“${name}” goes back to a draft, and its owner can publish it again.` : `“${name}” disappears from the site at once. The owner is told why and cannot publish it again until you reinstate it.`}
        confirmLabel={takenDown ? 'Reinstate' : 'Take down'}
        tone={takenDown ? 'primary' : 'danger'}
        reason={{ label: 'Reason', required: !takenDown, hint: takenDown ? 'Recorded in the audit trail.' : 'Shown to the owner and recorded in the audit trail.', maxLength: 500 }}
        pending={busy}
        error={open ? error : null}
        onConfirm={({ reason }) => run(reason)}
        onCancel={() => {
          setOpen(false)
          setError(null)
        }}
      />
    </>
  )
}
