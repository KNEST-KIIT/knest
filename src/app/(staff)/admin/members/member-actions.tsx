'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

export const STAFF_ROLES = [
  { value: '', label: 'Not staff' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'content_admin', label: 'Content admin' },
  { value: 'program_manager', label: 'Program manager' },
  { value: 'startup_manager', label: 'Startup manager' },
  { value: 'mentor_manager', label: 'Mentor manager' },
  { value: 'lab_admin', label: 'Lab admin' },
  { value: 'super_admin', label: 'Super admin' },
]

type Pending = 'role' | 'active' | 'erase' | null

/**
 * Role change, deactivate or reactivate, and erase for one account. Each opens the shared confirmation
 * dialog; a deactivation or role change asks for a reason, which the server records in the audit trail
 * with the change. A super admin cannot act on their own row (the server refuses; the controls are not
 * offered here either), and a staff account cannot be erased until its staff role is removed.
 */
export function MemberActions({ id, email, isActive, staffRole, isSelf }: { id: string; email: string; isActive: boolean; staffRole: string | null; isSelf: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedRole, setSelectedRole] = useState(staffRole ?? '')
  const [open, setOpen] = useState<Pending>(null)
  const [scrub, setScrub] = useState(false)
  const selectRef = useRef<HTMLSelectElement>(null)

  const selectedRoleLabel = STAFF_ROLES.find((r) => r.value === selectedRole)?.label ?? selectedRole

  function close() {
    setOpen(null)
    setError(null)
    // Cancelling a role change puts the select back to the role the account really has.
    setSelectedRole(staffRole ?? '')
    setScrub(false)
  }

  async function call(path: string, body: unknown) {
    setBusy(true)
    setError(null)
    const res = await formRequest(`/api/admin/members/${id}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not save.')
      return
    }
    setOpen(null)
    router.refresh()
  }

  return (
    <div className="flex min-w-[11rem] flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          ref={selectRef}
          aria-label={`Staff role for ${email}`}
          value={selectedRole}
          disabled={busy || isSelf}
          onChange={(event) => {
            setSelectedRole(event.target.value)
            if (event.target.value !== (staffRole ?? '')) setOpen('role')
          }}
          className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)]"
        >
          {STAFF_ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <Button type="button" size="sm" variant={isActive ? 'danger' : 'secondary'} disabled={busy || isSelf} onClick={() => setOpen('active')} aria-label={`${isActive ? 'Deactivate' : 'Reactivate'} ${email}`}>
          {isActive ? 'Deactivate' : 'Reactivate'}
        </Button>
        {!staffRole && !isSelf && (
          <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setOpen('erase')} aria-label={`Erase the data of ${email}`}>
            Erase data
          </Button>
        )}
      </div>
      {isSelf && <span className="text-xs text-[var(--color-ink-muted)]">This is your own account.</span>}
      {error && open === null && (
        <span role="alert" className="text-xs text-[var(--color-critical)]">
          {error}
        </span>
      )}

      <ConfirmDialog
        open={open === 'active'}
        title={isActive ? 'Deactivate this account?' : 'Reactivate this account?'}
        description={
          isActive
            ? `${email} will be signed out everywhere and blocked from signing in. Nothing is deleted, and you can reactivate the account later.`
            : `${email} will be able to sign in again.`
        }
        confirmLabel={isActive ? 'Deactivate account' : 'Reactivate account'}
        tone={isActive ? 'danger' : 'primary'}
        reason={{ label: 'Reason', required: isActive, hint: 'Recorded in the audit trail with this change. Do not include passwords or private details.', maxLength: 500 }}
        pending={busy}
        error={open === 'active' ? error : null}
        onConfirm={({ reason }) => call('active', { isActive: !isActive, reason })}
        onCancel={close}
      />

      <ConfirmDialog
        open={open === 'role'}
        title="Change staff role?"
        description={
          <>
            Set the staff role of {email} to <strong>{selectedRoleLabel}</strong>. This changes which screens they can open, and signs them out so the change applies at once.
          </>
        }
        confirmLabel="Change role"
        reason={{ label: 'Reason', required: true, hint: 'Recorded in the audit trail with this change.', maxLength: 500 }}
        pending={busy}
        error={open === 'role' ? error : null}
        onConfirm={({ reason }) => call('staff-role', { staffRole: selectedRole || null, reason })}
        onCancel={close}
      />

      <ConfirmDialog
        open={open === 'erase'}
        title="Erase this person’s data?"
        description={
          <>
            This anonymises the account for good. Their name, e-mail, profile, sign-in methods, notifications and event registrations are removed, and they can never sign in again. Applications and the audit trail are kept as organisation records. <strong>This cannot be undone.</strong>
          </>
        }
        confirmLabel="Erase data"
        tone="danger"
        typedConfirmation={{ phrase: email, label: `Type ${email} to confirm` }}
        pending={busy}
        error={open === 'erase' ? error : null}
        onConfirm={() => call('anonymise', { confirmEmail: email, scrubApplicationContent: scrub })}
        onCancel={close}
      >
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={scrub} onChange={(event) => setScrub(event.target.checked)} className="mt-0.5 size-[1.125rem] accent-[var(--color-signal)]" />
          <span>Also remove their typed application answers and uploaded documents. Leave this off to keep them for the retention period.</span>
        </label>
      </ConfirmDialog>
    </div>
  )
}
