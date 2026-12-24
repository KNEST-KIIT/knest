'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

/** Publishes an announcement to the public hackathon tab, participant notifications, and configured webhooks. */
export function BroadcastAnnouncement({ hackathonId }: { hackathonId: string }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [type, setType] = useState<'info' | 'success' | 'warning' | 'deadline' | 'winner'>('info')
  const [sendEmail, setSendEmail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setDone(null)
    const res = await formRequest(`/api/admin/hackathons/${hackathonId}/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body, type, sendEmail }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(typeof data?.error === 'string' ? data.error : 'Could not publish announcement.')
      return
    }
    setTitle('')
    setBody('')
    setType('info')
    setSendEmail(false)
    setDone('Announcement published to registered participants.')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      {done && <Alert tone="success">{done}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title">
          {(fieldProps) => (
            <Input
              {...fieldProps}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              required
              placeholder="e.g. Demo slots open at 4 PM"
            />
          )}
        </Field>
        <Field label="Category">
          {(fieldProps) => (
            <Select
              {...fieldProps}
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
            >
              <option value="info">Information</option>
              <option value="deadline">Deadline reminder</option>
              <option value="warning">Important alert</option>
              <option value="success">Update / milestone</option>
              <option value="winner">Winner announcement</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="Message">
        {(fieldProps) => (
          <Textarea
            {...fieldProps}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={4000}
            required
            placeholder="Write the message for participants..."
          />
        )}
      </Field>
      <label className="flex items-center gap-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
        <input
          type="checkbox"
          checked={sendEmail}
          onChange={(e) => setSendEmail(e.target.checked)}
          className="size-[1rem] accent-[var(--color-signal)]"
        />
        Also queue notification e-mails where applicable
      </label>
      <Button type="submit" loading={busy}>
        Publish announcement
      </Button>
    </form>
  )
}
