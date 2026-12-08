'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Tag } from '@/components/ui/tag'
import { formRequest } from '@/lib/form-request'
import { AssignAccess } from './assign-access'

export type StudentItem = { id: string; name: string | null; email: string; school: string | null; levelId: string | null; assignedOn: string | null }
type Option = { id: string; name: string }

const MAX_BULK = 100

/**
 * The students on this page, each with their own access control, and a way to change many at once: tick
 * students (or the whole page), pick an access type, confirm with a reason. The confirmation says how many
 * people will change, so a mis-click is visible before it happens.
 */
export function StudentsList({ students, levels }: { students: StudentItem[]; levels: Option[] }) {
  const router = useRouter()
  const [chosen, setChosen] = useState<string[]>([])
  const [target, setTarget] = useState<string>('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const allChosen = students.length > 0 && chosen.length === students.length
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))
  const targetLabel = target === '__none' ? 'no room' : (levels.find((l) => l.id === target)?.name ?? '')

  async function apply(reason: string) {
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/admin/access/assign-bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: chosen, levelId: target === '__none' ? null : target, reason }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setConfirming(false)
    setDone(`${data.changed} ${data.changed === 1 ? 'student' : 'students'} updated${data.skipped ? `, ${data.skipped} skipped` : ''}.`)
    setChosen([])
    setTarget('')
    router.refresh()
  }

  return (
    <div>
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] px-3 py-2">
        <label className="flex min-h-[2.75rem] items-center gap-2 text-[length:var(--text-small)] font-medium">
          <input type="checkbox" className="size-[1.125rem] accent-[var(--color-signal)]" checked={allChosen} onChange={() => setChosen(allChosen ? [] : students.map((s) => s.id))} />
          Select this page
        </label>
        <span className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]" aria-live="polite">
          {chosen.length === 0 ? 'Tick students to move several at once.' : `${chosen.length} selected`}
        </span>
        {chosen.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select
              aria-label="Incubation room for the selected students"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)]"
            >
              <option value="">Choose a room</option>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value="__none">Not placed</option>
            </select>
            <Button type="button" size="sm" disabled={!target || chosen.length > MAX_BULK} onClick={() => setConfirming(true)}>
              Apply to {chosen.length}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setChosen([])}>
              Clear
            </Button>
          </div>
        )}
      </div>
      {done && (
        <p role="status" className="mt-2 text-[length:var(--text-small)] font-medium text-[var(--color-ink)]">
          {done}
        </p>
      )}

      <ul className="mt-3 divide-y divide-[var(--color-line)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
        {students.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3">
            <input type="checkbox" className="size-[1.125rem] accent-[var(--color-signal)]" aria-label={`Select ${s.name ?? s.email}`} checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} />
            <Avatar name={s.name ?? s.email} size="xs" />
            <div className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]">
              <p className="text-[length:var(--text-small)] font-semibold">
                <Link href={`/admin/members/${s.id}`} className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">
                  {s.name ?? '(no name)'}
                </Link>
              </p>
              <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                {s.email}
                {s.school ? ` · ${s.school}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {s.assignedOn ? <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Since {s.assignedOn}</span> : <Tag tone="neutral">None yet</Tag>}
              <AssignAccess userId={s.id} label={s.name ?? s.email} levelId={s.levelId} levels={levels} />
            </div>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={confirming}
        title={target === '__none' ? `Take ${chosen.length} students out of their room?` : `Move ${chosen.length} students to another room?`}
        description={target === '__none' ? 'They will no longer be in an incubation room.' : `Each selected student will move to ${targetLabel}. Students who are already there are left as they are.`}
        confirmLabel={target === '__none' ? 'Take out of room' : 'Move to room'}
        tone={target === '__none' ? 'danger' : 'primary'}
        reason={{ label: 'Reason', hint: 'Recorded in the audit trail against each student.', maxLength: 500 }}
        pending={busy}
        error={confirming ? error : null}
        onConfirm={({ reason }) => apply(reason)}
        onCancel={() => {
          setConfirming(false)
          setError(null)
        }}
      />
    </div>
  )
}
