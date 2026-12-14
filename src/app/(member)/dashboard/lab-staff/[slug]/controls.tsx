'use client'

import { formRequest } from '@/lib/form-request'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ConfirmDialog } from '@/components/ui'
import { minuteLabel, WEEKDAYS } from '@/lib/lab-format'

const BUTTON = 'inline-flex min-h-[var(--control-height-md)] items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 text-[length:var(--text-small)] font-medium'
const FIELD = 'min-h-[var(--control-height-md)] rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-2 text-base md:text-[length:var(--text-small)]'

/** One small helper for every control here: POST JSON, show the server's own message on failure, refresh on success. */
function useCall() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  async function call(path: string, body: unknown): Promise<boolean> {
    setPending(true)
    setError(null)
    setDone(false)
    const res = await formRequest(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    setPending(false)
    if (!res?.ok) {
      setError(data?.error ?? 'That did not go through. Try again.')
      return false
    }
    setDone(true)
    startRefresh(() => router.refresh())
    return true
  }
  return { pending: pending || refreshing, error, done, call }
}

const Error_ = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="text-xs text-[var(--color-critical)]">
      {text}
    </p>
  ) : null

// ---------------------------------------------------------------------------------------------- queue

export function DecisionControls({ id, staff, requiresAssistant }: { id: string; staff: { userId: string; label: string }[]; requiresAssistant: boolean }) {
  const { pending, error, call } = useCall()
  const [mode, setMode] = useState<'none' | 'reject' | 'propose'>('none')
  const [assistant, setAssistant] = useState('')
  const [approveNote, setApproveNote] = useState('')
  const endpoint = `/api/labs/bookings/${id}/decide`

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-[length:var(--text-small)]">
          Assistant{requiresAssistant ? '' : ' (optional)'}
          <select id={`assistant-${id}`} className={FIELD} value={assistant} onChange={(e) => setAssistant(e.target.value)} disabled={pending}>
            <option value="">None</option>
            {staff.map((s) => (
              <option key={s.userId} value={s.userId}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={BUTTON}
          aria-busy={pending || undefined}
          onClick={() => {
            if (pending) return
            void call(endpoint, { action: 'approve', assistantUserId: assistant || null, note: approveNote })
          }}
        >
          Approve
        </button>
        <label className="flex items-center gap-2 text-[length:var(--text-small)]">
          Note to the person (optional)
          <input id={`approve-note-${id}`} maxLength={500} value={approveNote} onChange={(e) => setApproveNote(e.target.value)} disabled={pending} className={`${FIELD} w-full min-w-0 sm:w-auto sm:min-w-[12rem]`} />
        </label>
        <button type="button" className={BUTTON} onClick={() => setMode(mode === 'reject' ? 'none' : 'reject')} aria-expanded={mode === 'reject'}>
          Decline…
        </button>
        <button type="button" className={BUTTON} onClick={() => setMode(mode === 'propose' ? 'none' : 'propose')} aria-expanded={mode === 'propose'}>
          Suggest another time…
        </button>
      </div>

      {mode === 'reject' && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const note = String(new FormData(e.currentTarget).get('note') ?? '')
            void call(endpoint, { action: 'reject', note })
          }}
        >
          <label className="flex flex-col text-[length:var(--text-small)]">
            Reason (the person will read this)
            <input name="note" required minLength={3} maxLength={500} className={`${FIELD} w-full min-w-0 sm:w-auto sm:min-w-[18rem]`} />
          </label>
          <button type="submit" className={BUTTON} aria-busy={pending || undefined} onClick={(e) => { if (pending) e.preventDefault() }}>
            Send decision
          </button>
        </form>
      )}

      {mode === 'propose' && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            // The picker is read as India time, whatever the browser's own zone is.
            const toIso = (v: FormDataEntryValue | null) => new Date(`${String(v)}:00+05:30`).toISOString()
            void call(endpoint, { action: 'propose', startsAt: toIso(f.get('start')), endsAt: toIso(f.get('end')), note: String(f.get('note') ?? '') })
          }}
        >
          <label className="flex flex-col text-[length:var(--text-small)]">
            New start (IST)
            <input name="start" type="datetime-local" required className={FIELD} />
          </label>
          <label className="flex flex-col text-[length:var(--text-small)]">
            New end (IST)
            <input name="end" type="datetime-local" required className={FIELD} />
          </label>
          <label className="flex flex-col text-[length:var(--text-small)]">
            Note (optional)
            <input name="note" maxLength={500} className={FIELD} />
          </label>
          <button type="submit" className={BUTTON} aria-busy={pending || undefined} onClick={(e) => { if (pending) e.preventDefault() }}>
            Send suggestion
          </button>
        </form>
      )}
      <Error_ text={error} />
    </div>
  )
}

export function AttendanceControls({ id }: { id: string }) {
  const { pending, error, call } = useCall()
  const [noShow, setNoShow] = useState(false)
  const endpoint = `/api/labs/bookings/${id}/attendance`
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON} disabled={pending} onClick={() => call(endpoint, { outcome: 'attended' })}>
          Mark attended
        </button>
        <button type="button" className={BUTTON} onClick={() => setNoShow(!noShow)} aria-expanded={noShow}>
          Mark no-show…
        </button>
      </div>
      {noShow && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void call(endpoint, { outcome: 'no_show', reason: String(new FormData(e.currentTarget).get('reason') ?? '') })
          }}
        >
          <label className="flex flex-col text-[length:var(--text-small)]">
            Reason
            <input name="reason" required minLength={3} maxLength={300} className={`${FIELD} w-full min-w-0 sm:w-auto sm:min-w-[16rem]`} />
          </label>
          <button type="submit" className={BUTTON} disabled={pending}>
            Record no-show
          </button>
        </form>
      )}
      <p className="text-xs text-[var(--color-ink-muted)]">Recorded by hand and labelled as manual.</p>
      <Error_ text={error} />
    </div>
  )
}

export function CancelControls({ id }: { id: string }) {
  const { pending, error, call } = useCall()
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className={BUTTON} onClick={() => setOpen(!open)} aria-expanded={open}>
        Cancel this booking…
      </button>
      {open && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void call(`/api/labs/bookings/${id}/cancel`, { note: String(new FormData(e.currentTarget).get('note') ?? '') })
          }}
        >
          <label className="flex flex-col text-[length:var(--text-small)]">
            Reason (the person will read this)
            <input name="note" required minLength={3} maxLength={500} className={`${FIELD} w-full min-w-0 sm:w-auto sm:min-w-[18rem]`} />
          </label>
          <button type="submit" className={BUTTON} disabled={pending}>
            Cancel and tell them
          </button>
        </form>
      )}
      <Error_ text={error} />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- settings

export type SettingsValues = {
  name: string
  department: string
  description: string
  capacity: number
  slotMinutes: number
  maxConsecutiveSlots: number
  minLeadMinutes: number
  maxHorizonDays: number
  maxOpenRequests: number
  maxHoursPerWeek: number
  cancelCutoffMinutes: number
  escalateAfterHours: number
  departmentId: string | null
  eligibility: 'verified' | 'onboarded'
  requiresAssistant: boolean
}

const NUMBER_FIELDS: { key: keyof SettingsValues; label: string; hint?: string }[] = [
  { key: 'capacity', label: 'People at a time' },
  { key: 'slotMinutes', label: 'Block length (minutes)' },
  { key: 'maxConsecutiveSlots', label: 'Most blocks in a row' },
  { key: 'minLeadMinutes', label: 'Minimum notice (minutes)' },
  { key: 'maxHorizonDays', label: 'Book up to (days ahead)' },
  { key: 'maxOpenRequests', label: 'Requests waiting, per person' },
  { key: 'maxHoursPerWeek', label: 'Hours per week, per person' },
  { key: 'cancelCutoffMinutes', label: 'Cancel up to (minutes before)' },
  { key: 'escalateAfterHours', label: 'Escalate a waiting request after (hours)' },
]

export function SettingsForm({
  slug,
  values,
  isAdmin,
  isActive,
  departments = [],
}: {
  slug: string
  values: SettingsValues
  isAdmin: boolean
  isActive: boolean
  departments?: { id: string; label: string }[]
}) {
  const { pending, error, done, call } = useCall()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const settings: Record<string, unknown> = {
          name: f.get('name'),
          department: f.get('department'),
          description: String(f.get('description') ?? '') || null,
          eligibility: f.get('eligibility'),
          requiresAssistant: f.get('requiresAssistant') === 'on',
        }
        for (const field of NUMBER_FIELDS) settings[field.key] = Number(f.get(field.key))
        if (isAdmin && departments.length > 0) settings.departmentId = String(f.get('departmentId') ?? '') || null
        void call(`/api/labs/${slug}/manage`, { action: 'update', settings: isAdmin ? { ...settings, isActive: f.get('isActive') === 'on' } : settings })
      }}
    >
      <p className="rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] p-3 text-[length:var(--text-small)]">
        These are the rules this lab applies. The starting values are recommendations and not an approved policy: set what your lab actually needs.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col text-[length:var(--text-small)]">
          Name
          <input name="name" defaultValue={values.name} required minLength={2} maxLength={100} className={FIELD} />
        </label>
        <label className="flex flex-col text-[length:var(--text-small)]">
          Department
          <input name="department" defaultValue={values.department} maxLength={100} className={FIELD} />
        </label>
      </div>
      {isAdmin && departments.length > 0 && (
        <label className="flex flex-col text-[length:var(--text-small)] sm:max-w-sm">
          Place in the department hierarchy
          <select name="departmentId" defaultValue={values.departmentId ?? ''} className={FIELD}>
            <option value="">Not placed</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex flex-col text-[length:var(--text-small)]">
        About this lab
        <textarea name="description" defaultValue={values.description} maxLength={2000} rows={3} className="rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-2" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {NUMBER_FIELDS.map((f) => (
          <label key={f.key} className="flex flex-col text-[length:var(--text-small)]">
            {f.label}
            <input name={f.key} type="number" min={0} defaultValue={values[f.key] as number} required className={FIELD} />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[length:var(--text-small)]">
          Who can book
          <select name="eligibility" defaultValue={values.eligibility} className={`${FIELD} min-w-0 max-w-full`}>
            <option value="onboarded">Members who finished their profile</option>
            <option value="verified">Any member with a verified email</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-[length:var(--text-small)]">
          <input type="checkbox" name="requiresAssistant" defaultChecked={values.requiresAssistant} /> An assistant must be assigned to approve
        </label>
        {isAdmin && (
          <label className="flex items-center gap-2 text-[length:var(--text-small)]">
            <input type="checkbox" name="isActive" defaultChecked={isActive} /> Open for booking
          </label>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className={BUTTON} disabled={pending}>
          Save settings
        </button>
        {done && <span role="status" className="text-sm font-semibold">Saved.</span>}
      </div>
      <Error_ text={error} />
    </form>
  )
}

// ---------------------------------------------------------------------------------------------- hours

type Window = { weekday: number; opensMinute: number; closesMinute: number }
const toMinutes = (value: string) => {
  const [h, m] = value.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

export function HoursEditor({ slug, initial }: { slug: string; initial: Window[] }) {
  const { pending, error, done, call } = useCall()
  const [windows, setWindows] = useState<Window[]>(initial)
  const update = (i: number, patch: Partial<Window>) => setWindows((w) => w.map((x, idx) => (idx === i ? { ...x, ...patch } : x)))
  return (
    <div className="flex flex-col gap-3">
      {windows.length === 0 && <p className="text-[var(--color-ink-muted)]">No opening hours yet, so nothing can be booked.</p>}
      <ul className="flex flex-col gap-2">
        {windows.map((w, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select aria-label="Day" value={w.weekday} onChange={(e) => update(i, { weekday: Number(e.target.value) })} className={FIELD}>
              {WEEKDAYS.map((d, n) => (
                <option key={d} value={n}>
                  {d}
                </option>
              ))}
            </select>
            <input aria-label="Opens" type="time" value={minuteLabel(w.opensMinute)} onChange={(e) => update(i, { opensMinute: toMinutes(e.target.value) })} className={FIELD} />
            <span>to</span>
            <input aria-label="Closes" type="time" value={w.closesMinute === 1440 ? '23:59' : minuteLabel(w.closesMinute)} onChange={(e) => update(i, { closesMinute: toMinutes(e.target.value) })} className={FIELD} />
            <button
              type="button"
              className={BUTTON}
              aria-label={`Remove ${WEEKDAYS[w.weekday]} ${minuteLabel(w.opensMinute)} to ${w.closesMinute === 1440 ? '23:59' : minuteLabel(w.closesMinute)} window`}
              onClick={() => setWindows((all) => all.filter((_, idx) => idx !== i))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON} onClick={() => setWindows((w) => [...w, { weekday: 1, opensMinute: 9 * 60, closesMinute: 17 * 60 }])}>
          Add a window
        </button>
        <button type="button" className={BUTTON} disabled={pending} onClick={() => call(`/api/labs/${slug}/manage`, { action: 'hours', windows })}>
          Save opening hours
        </button>
        {done && <span role="status" className="text-sm font-semibold">Saved.</span>}
      </div>
      <p className="text-xs text-[var(--color-ink-muted)]">Times are India Standard Time. Bookings already made are not changed; cancel any that no longer fit.</p>
      <Error_ text={error} />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- closed dates

export function BlackoutManager({ slug, blackouts }: { slug: string; blackouts: { id: string; startsOn: string; endsOn: string; reason: string }[] }) {
  const { pending, error, call } = useCall()
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; label: string } | null>(null)
  return (
    <div className="flex flex-col gap-3">
      {blackouts.length === 0 ? (
        <p className="text-[var(--color-ink-muted)]">No closed dates.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {blackouts.map((b) => {
            const label = b.startsOn === b.endsOn ? b.startsOn : `${b.startsOn} to ${b.endsOn}`
            return (
              <li key={b.id} className="flex flex-wrap items-center gap-3 text-[length:var(--text-small)]">
                <span>
                  {label}
                  {b.reason ? `: ${b.reason}` : ''}
                </span>
                <button
                  type="button"
                  className={BUTTON}
                  aria-label={`Remove closed date ${label}`}
                  onClick={() => setConfirmRemove({ id: b.id, label })}
                >
                  Remove
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (pending) return
          const formEl = e.currentTarget
          const f = new FormData(formEl)
          const ok = await call(`/api/labs/${slug}/manage`, { action: 'blackout-add', blackout: { startsOn: f.get('from'), endsOn: f.get('to') || f.get('from'), reason: f.get('reason') } })
          if (ok) formEl.reset()
        }}
      >
        <label className="flex flex-col text-[length:var(--text-small)]">
          From
          <input name="from" type="date" required className={FIELD} />
        </label>
        <label className="flex flex-col text-[length:var(--text-small)]">
          To (optional)
          <input name="to" type="date" className={FIELD} />
        </label>
        <label className="flex flex-col text-[length:var(--text-small)]">
          Reason
          <input name="reason" maxLength={200} className={FIELD} />
        </label>
        <button type="submit" className={BUTTON} aria-busy={pending || undefined}>
          Close these dates
        </button>
      </form>
      <Error_ text={error} />
      <ConfirmDialog
        open={confirmRemove !== null}
        title="Reopen these closed dates?"
        description={`Members will be able to book slots during ${confirmRemove?.label ?? 'this period'} according to regular hours.`}
        confirmLabel="Remove closed dates"
        tone="danger"
        pending={pending}
        error={error}
        onConfirm={async () => {
          if (!confirmRemove || pending) return
          const ok = await call(`/api/labs/${slug}/manage`, { action: 'blackout-remove', blackoutId: confirmRemove.id })
          if (ok) setConfirmRemove(null)
        }}
        onCancel={() => {
          if (!pending) setConfirmRemove(null)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------- staff

export function StaffManager({
  slug,
  staff,
  isAdmin,
  invites,
}: {
  slug: string
  staff: { id: string; role: string; label: string }[]
  isAdmin: boolean
  /** Open invitations, for a head or administrator. */
  invites: { id: string; email: string; role: string; expired: boolean }[]
}) {
  const router = useRouter()
  const { pending, error, call } = useCall()
  const [notice, setNotice] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<{ kind: 'staff' | 'invite'; id: string; label: string } | null>(null)

  // Adding is its own request because the answer matters: an existing account is added, anyone else is invited.
  async function add(form: HTMLFormElement) {
    if (adding) return
    const f = new FormData(form)
    const email = String(f.get('email') ?? '')
    setAdding(true)
    setAddError(null)
    setNotice(null)
    const res = await formRequest(`/api/labs/${slug}/manage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'staff-add', staff: { email, role: f.get('role') } }) }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    setAdding(false)
    if (!res?.ok) {
      setAddError(data?.error ?? 'That did not go through. Try again.')
      return
    }
    setNotice(data?.invited ? `Invitation sent to ${email}. They join when they open the link. If it does not arrive, send them this link: ${data.link}` : `${email} was added, and has been told by email.`)
    form.reset()
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {staff.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 text-[length:var(--text-small)]">
            <span>
              {s.label} <strong>({s.role})</strong>
            </span>
            {(isAdmin || s.role !== 'head') && (
              <button
                type="button"
                className={BUTTON}
                aria-label={`Remove ${s.label} from lab staff`}
                onClick={() => setConfirmTarget({ kind: 'staff', id: s.id, label: s.label })}
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      {invites.length > 0 && (
        <div>
          <h3 className="text-[length:var(--text-small)] font-semibold">Invited, not joined yet</h3>
          <ul className="mt-1 flex flex-col gap-2">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 text-[length:var(--text-small)]">
                <span className="[overflow-wrap:anywhere]">
                  {i.email} <strong>({i.role})</strong>
                  <span className="ml-2 text-[var(--color-ink-muted)]">{i.expired ? 'Link expired' : 'Waiting for them'}</span>
                </span>
                {(isAdmin || i.role !== 'head') && (
                  <>
                    <button type="button" className={BUTTON} disabled={pending} onClick={() => call(`/api/labs/${slug}/manage`, { action: 'invite-resend', inviteId: i.id })}>
                      Resend
                    </button>
                    <button
                      type="button"
                      className={BUTTON}
                      aria-label={`Cancel invitation for ${i.email}`}
                      onClick={() => setConfirmTarget({ kind: 'invite', id: i.id, label: i.email })}
                    >
                      Cancel
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={confirmTarget !== null}
        title={confirmTarget?.kind === 'invite' ? 'Cancel this lab invitation?' : 'Remove this staff member?'}
        description={
          confirmTarget?.kind === 'invite'
            ? `The invitation link sent to ${confirmTarget.label} will stop working.`
            : `${confirmTarget?.label ?? 'This person'} will lose access to this lab console immediately.`
        }
        confirmLabel={confirmTarget?.kind === 'invite' ? 'Cancel invitation' : 'Remove staff'}
        tone="danger"
        pending={pending}
        error={error}
        onConfirm={async () => {
          if (!confirmTarget || pending) return
          const ok = await call(`/api/labs/${slug}/manage`, {
            action: confirmTarget.kind === 'invite' ? 'invite-revoke' : 'staff-remove',
            ...(confirmTarget.kind === 'invite' ? { inviteId: confirmTarget.id } : { staffId: confirmTarget.id }),
          })
          if (ok) setConfirmTarget(null)
        }}
        onCancel={() => {
          if (!pending) setConfirmTarget(null)
        }}
      />

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add(e.currentTarget)
        }}
      >
        <label className="flex flex-col text-[length:var(--text-small)]">
          Their email address
          <input name="email" type="email" required className={`${FIELD} w-full min-w-0 sm:w-auto sm:min-w-[16rem]`} />
        </label>
        <label className="flex flex-col text-[length:var(--text-small)]">
          Role
          <select name="role" className={FIELD} defaultValue="assistant">
            <option value="assistant">Assistant</option>
            {isAdmin && <option value="head">Head</option>}
          </select>
        </label>
        <button type="submit" className={BUTTON} disabled={pending || adding}>
          Add
        </button>
      </form>
      <p className="text-xs text-[var(--color-ink-muted)]">Someone who already has a KNEST account is added at once and told by email. Anyone else gets an invitation by email and joins when they open it.</p>
      {notice && (
        <p role="status" className="text-xs font-medium text-[var(--color-ink)]">
          {notice}
        </p>
      )}
      <Error_ text={addError ?? error} />
    </div>
  )
}
