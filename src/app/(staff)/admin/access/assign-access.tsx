'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

type Option = { id: string; name: string }

/**
 * Choose the access type a student holds. A change opens the shared confirmation with an optional reason, which
 * goes into the audit trail. Choosing "No access" removes the assignment. The select returns to the real value
 * if the change is cancelled.
 */
export function AssignAccess({ userId, label, levelId, levels }: { userId: string; label: string; levelId: string | null; levels: Option[] }) {
  const router = useRouter()
  const [pending, setPending] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const open = pending !== undefined
  const targetName = pending === null ? 'No access' : (levels.find((l) => l.id === pending)?.name ?? '')

  async function confirm(reason: string) {
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/admin/access/assign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, levelId: pending, reason }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setPending(undefined)
    router.refresh()
  }

  return (
    <>
      <select
        aria-label={`Access type for ${label}`}
        value={levelId ?? ''}
        onChange={(event) => setPending(event.target.value === '' ? null : event.target.value)}
        className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)]"
      >
        <option value="">No access</option>
        {levels.map((level) => (
          <option key={level.id} value={level.id}>
            {level.name}
          </option>
        ))}
      </select>
      <ConfirmDialog
        open={open}
        title={pending === null ? 'Remove room access?' : 'Change room access?'}
        description={pending === null ? `${label} will no longer be cleared for any room.` : `${label} will be given the ${targetName} access type, and be cleared for the rooms it opens.`}
        confirmLabel={pending === null ? 'Remove access' : 'Change access'}
        tone={pending === null ? 'danger' : 'primary'}
        reason={{ label: 'Reason', hint: 'Recorded in the audit trail with this change.', maxLength: 500 }}
        pending={busy}
        error={open ? error : null}
        onConfirm={({ reason }) => confirm(reason)}
        onCancel={() => {
          setPending(undefined)
          setError(null)
        }}
      />
    </>
  )
}
