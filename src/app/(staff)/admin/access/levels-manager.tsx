'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Alert, Button, Field, Input, Tag, Textarea } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import { formRequest } from '@/lib/form-request'
import type { LevelRow } from '@/server/access/service'

type SpaceOption = { id: string; name: string }

async function send(path: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await formRequest(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { ok: true } : { ok: false, error: data?.error ?? 'That did not save.' }
}

function SpaceChecklist({ spaces, chosen, onChange }: { spaces: SpaceOption[]; chosen: string[]; onChange: (ids: string[]) => void }) {
  if (spaces.length === 0) {
    return (
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        There are no spaces yet.{' '}
        <Link href="/admin/access/rooms" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
          Add spaces first
        </Link>
        , then choose which ones this room opens. A room can also exist with perks only.
      </p>
    )
  }
  return (
    <fieldset>
      <legend className="text-[length:var(--text-small)] font-medium">Spaces this room opens</legend>
      <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] lg:grid-cols-[minmax(0,1fr)] xl:grid-cols-[repeat(2,minmax(0,1fr))]">
        {spaces.map((space) => {
          const on = chosen.includes(space.id)
          return (
            <li key={space.id} className="min-w-0">
              <label className="flex min-h-[2.75rem] min-w-0 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] px-3 text-[length:var(--text-small)] hover:bg-[var(--color-paper-soft)]">
                <input type="checkbox" className="size-[1.5rem] accent-[var(--color-signal)]" checked={on} onChange={() => onChange(on ? chosen.filter((id) => id !== space.id) : [...chosen, space.id])} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{space.name}</span>
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}

/** The fields an incubation room is made of, shared by the create form and the edit form. */
function RoomFields({
  name,
  setName,
  summary,
  setSummary,
  perks,
  setPerks,
  spaces,
  chosen,
  setChosen,
}: {
  name: string
  setName: (v: string) => void
  summary: string
  setSummary: (v: string) => void
  perks: string
  setPerks: (v: string) => void
  spaces: SpaceOption[]
  chosen: string[]
  setChosen: (ids: string[]) => void
}) {
  return (
    <>
      <Field label="Room name" hint="For example: Ideation, Ignition, Liftoff.">
        {(props) => <Input {...props} required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />}
      </Field>
      <Field label="What it is for" optional hint="Who this room is for. Up to 300 characters.">
        {(props) => <Textarea {...props} rows={2} maxLength={300} value={summary} onChange={(event) => setSummary(event.target.value)} />}
      </Field>
      <Field label="Perks and benefits" optional hint="One per line, for example: Free prototyping hours. Students in this room see them on their dashboard.">
        {(props) => <Textarea {...props} rows={5} value={perks} onChange={(event) => setPerks(event.target.value)} />}
      </Field>
      <SpaceChecklist spaces={spaces} chosen={chosen} onChange={setChosen} />
    </>
  )
}

/** Create an incubation room: a name, what it is for, its perks, and the spaces it opens. */
export function AddLevel({ rooms }: { rooms: SpaceOption[] }) {
  const router = useRouter()
  const [name, setName] = useState('')
  const [summary, setSummary] = useState('')
  const [perks, setPerks] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await send('/api/admin/access/levels', { name, summary, perks, roomIds: chosen })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setName('')
    setSummary('')
    setPerks('')
    setChosen([])
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <RoomFields name={name} setName={setName} summary={summary} setSummary={setSummary} perks={perks} setPerks={setPerks} spaces={rooms} chosen={chosen} setChosen={setChosen} />
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="submit" loading={busy}>
          Create incubation room
        </Button>
      </div>
    </form>
  )
}

/** One incubation room: its perks, the spaces it opens and who is in it, with edit and switch-off. */
export function LevelCard({ level, rooms }: { level: LevelRow; rooms: SpaceOption[] }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(level.name)
  const [summary, setSummary] = useState(level.summary ?? '')
  const [perks, setPerks] = useState(level.perks.join('\n'))
  const [chosen, setChosen] = useState(level.rooms.map((r) => r.id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/access/levels/${level.id}`, { name, summary, perks, roomIds: chosen })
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

  // The edit list shows the spaces that are on, plus any this room already holds that have since been switched off.
  const options = [...rooms, ...level.rooms.filter((r) => !rooms.some((o) => o.id === r.id)).map((r) => ({ id: r.id, name: `${r.name} (off)` }))]

  return (
    <section aria-label={level.name} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)]">
      {editing ? (
        <div className="flex flex-col gap-4">
          <RoomFields name={name} setName={setName} summary={summary} setSummary={setSummary} perks={perks} setPerks={setPerks} spaces={options} chosen={chosen} setChosen={setChosen} />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex gap-2">
            <Button type="button" size="sm" loading={busy} onClick={save}>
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
                setPerks(level.perks.join('\n'))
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

          <p className="mt-3 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Perks</p>
          {level.perks.length === 0 ? (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">None written yet. Choose Edit to add them.</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {level.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  <Icon name="check" className="mt-0.5 size-[1rem] text-[var(--color-positive)]" />
                  <span className="[overflow-wrap:anywhere]">{perk}</span>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-3 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Spaces</p>
          {level.rooms.length === 0 ? (
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">No spaces yet.</p>
          ) : (
            <ul className="mt-1 flex flex-wrap gap-1">
              {level.rooms.map((room) => (
                <li key={room.id} className={`rounded-full bg-[var(--color-paper-soft)] px-2 py-0.5 text-[length:var(--text-micro)] ${room.isActive ? 'text-[var(--color-ink-soft)]' : 'text-[var(--color-ink-muted)] line-through'}`}>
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
