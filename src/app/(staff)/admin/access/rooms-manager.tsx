'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Tag, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import type { RoomRow } from '@/server/access/service'

async function send(path: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const res = await formRequest(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { ok: true } : { ok: false, error: data?.error ?? 'That did not save.' }
}

/** Add a space. Spaces are switched off, never deleted, so the audit trail and past assignments keep their meaning. */
export function AddRoom() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const result = await send('/api/admin/access/rooms', { name, description })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setName('')
    setDescription('')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Space name" hint="For example: Prototyping floor, Electronics bench, 3D printing.">
        {(props) => <Input {...props} required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />}
      </Field>
      <Field label="What it is" optional hint="A line to help staff choose the right spaces. Up to 300 characters.">
        {(props) => <Textarea {...props} rows={2} maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} />}
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <div>
        <Button type="submit" loading={busy} disabled={name.trim().length < 2}>
          Add space
        </Button>
      </div>
    </form>
  )
}

/** One row of the rooms list, with inline edit and a switch-off or switch-on button. */
export function RoomRowControls({ room }: { room: RoomRow }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(room.name)
  const [description, setDescription] = useState(room.description ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/access/rooms/${room.id}`, { name, description })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setEditing(false)
    router.refresh()
  }

  async function toggle() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/access/rooms/${room.id}`, { isActive: !room.isActive })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    router.refresh()
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <Field label="Space name">{(props) => <Input {...props} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
        <Field label="What it is" optional>
          {(props) => <Textarea {...props} rows={2} maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} />}
        </Field>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex gap-2">
          <Button type="button" size="sm" loading={busy} onClick={save} disabled={name.trim().length < 2}>
            Save
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditing(false)
              setName(room.name)
              setDescription(room.description ?? '')
              setError(null)
            }}
          >
            Cancel
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
          Edit
        </Button>
        <Button type="button" size="sm" variant={room.isActive ? 'ghost' : 'secondary'} disabled={busy} onClick={toggle}>
          {room.isActive ? 'Switch off' : 'Switch on'}
        </Button>
        {!room.isActive && <Tag tone="neutral">Off</Tag>}
      </div>
      {error && (
        <span role="alert" className="text-[length:var(--text-micro)] text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </div>
  )
}
