'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Alert, Button, Field, Input, Tag, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import type { LevelRow } from '@/server/access/service'

type RoomOption = { id: string; name: string }

async function send(path: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await formRequest(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { ok: true } : { ok: false, error: data?.error ?? 'That did not save.' }
}

function RoomChecklist({ rooms, chosen, onChange }: { rooms: RoomOption[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  if (rooms.length === 0) {
    return (
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        There are no rooms yet.{' '}
        <Link href="/admin/access/rooms" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
          Add rooms first
        </Link>
        , then choose which ones this type opens.
      </p>
    )
  }
  return (
    <fieldset>
      <legend className="text-[length:var(--text-small)] font-medium">Rooms this type opens</legend>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {rooms.map((room) => {
          const on = chosen.includes(room.id)
          return (
            <li key={room.id}>
              <label className="flex min-h-[2.75rem] cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] px-3 text-[length:var(--text-small)] hover:bg-[var(--color-paper-soft)]">
                <input type="checkbox" className="size-5" checked={on} onChange={() => onChange(on ? chosen.filter((id) => id !== room.id) : [...chosen, room.id])} />
                <span className="[overflow-wrap:anywhere]">{room.name}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}

/** Create an access type: a name, a summary, and the rooms it opens. */
export function AddLevel({ rooms }: { rooms: RoomOption[] }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [summary, setSummary] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await send('/api/admin/access/levels', { name, summary, roomIds: chosen })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setName('')
    setSummary('')
    setChosen([])
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Access type name" hint="For example: Visitor, Prototyping, Full workshop.">
        {(props) => <Input {...props} required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />}
      </Field>
      <Field label="What it is for" optional hint="Who should get this type. Up to 300 characters.">
        {(props) => <Textarea {...props} rows={2} maxLength={300} value={summary} onChange={(event) => setSummary(event.target.value)} />}
      </Field>
      <RoomChecklist rooms={rooms} chosen={chosen} onChange={setChosen} />
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="submit" loading={busy} disabled={name.trim().length < 2}>
          Create access type
        </Button>
      </div>
    </form>
  )
}

/** One access type: what it opens and who holds it, with edit and switch-off. */
export function LevelCard({ level, rooms }: { level: LevelRow; rooms: RoomOption[] }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(level.name)
  const [summary, setSummary] = useState(level.summary ?? '')
  const [chosen, setChosen] = useState(level.rooms.map((r) => r.id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/access/levels/${level.id}`, { name, summary, roomIds: chosen })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setEditing(false)
    router.refresh()
  }

  async function toggle() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/access/levels/${level.id}`, { isActive: !level.isActive })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    router.refresh()
  }

  // An editable list shows the rooms that are on, plus any this type already holds that have since been switched off.
  const options = [...rooms, ...level.rooms.filter((r) => !rooms.some((o) => o.id === r.id)).map((r) => ({ id: r.id, name: `${r.name} (off)` }))]

  return (
    <section aria-label={level.name} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]">
      {editing ? (
        <div className="flex flex-col gap-4">
          <Field label="Access type name">{(props) => <Input {...props} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
          <Field label="What it is for" optional>
            {(props) => <Textarea {...props} rows={2} maxLength={300} value={summary} onChange={(event) => setSummary(event.target.value)} />}
          </Field>
          <RoomChecklist rooms={options} chosen={chosen} onChange={setChosen} />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex gap-2">
            <Button type="button" size="sm" loading={busy} onClick={save} disabled={name.trim().length < 2}>
              Save changes
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false)
                setName(level.name)
                setSummary(level.summary ?? '')
                setChosen(level.rooms.map((r) => r.id))
                setError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[length:var(--text-body)] font-semibold text-[var(--color-ink)] [overflow-wrap:anywhere]">{level.name}</h3>
              {level.summary && <p className="mt-0.5 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{level.summary}</p>}
            </div>
            {!level.isActive && <Tag tone="neutral">Off</Tag>}
          </div>
          <p className="mt-3 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Opens</p>
          {level.rooms.length === 0 ? (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">No rooms yet.</p>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-1">
              {level.rooms.map((room) => (
                <li key={room.id} className={`rounded-full px-2 py-0.5 text-[length:var(--text-micro)] ${room.isActive ? 'bg-[var(--color-paper-soft)] text-[var(--color-ink-soft)]' : 'bg-[var(--color-paper-soft)] text-[var(--color-ink-muted)] line-through'}`}>
                  {room.name}
                  {!room.isActive && <span className="sr-only"> (switched off)</span>}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-line)] pt-3">
            <p className="text-[length:var(--text-small)] tabular-nums text-[var(--color-ink-soft)]">
              <Link href={`/admin/access/students?level=${level.id}`} className="font-semibold text-[var(--color-ink)] underline-offset-4 hover:underline">
                {level.studentCount}
              </Link>{' '}
              {level.studentCount === 1 ? 'student' : 'students'}
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
                Edit
              </Button>
              <Button type="button" size="sm" variant={level.isActive ? 'ghost' : 'secondary'} disabled={busy} onClick={toggle}>
                {level.isActive ? 'Switch off' : 'Switch on'}
              </Button>
            </div>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[length:var(--text-micro)] text-[var(--color-critical)]">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
