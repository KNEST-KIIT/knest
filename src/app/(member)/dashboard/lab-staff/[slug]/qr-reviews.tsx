'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Input, Tag } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { formRequest } from '@/lib/form-request'

export type QrReviewItem = {
  id: string
  bookingId: string
  side: 'student' | 'staff'
  action: 'in' | 'out'
  code: string | null
  studentName: string
  startsAt: string
  endsAt: string
  effectiveAt: string | null
  receivedAt: string
}

/** Held QR scans awaiting lab head review (T11/T14). */
export function QrReviewQueue({ items }: { items: QrReviewItem[] }) {
  const router = useRouter()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (items.length === 0) {
    return <p className="text-[var(--color-ink-muted)]">No flagged QR scans are waiting for review.</p>
  }

  async function decide(id: string, approve: boolean) {
    const note = (notes[id] ?? '').trim()
    if (note.length < 3) {
      setError('Enter a short reason (at least 3 characters) before deciding.')
      return
    }
    setBusyId(id)
    setError(null)
    const res = await formRequest(`/api/lab-attendance/reviews/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approve, note }),
    })
    const data = await res.json().catch(() => ({}))
    setBusyId(null)
    if (!res.ok) {
      setError(typeof data?.error === 'string' ? data.error : 'That decision did not save.')
      return
    }
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="divide-y divide-[var(--color-line)]">
        {items.map((item) => (
          <li key={item.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--color-ink)]">{item.studentName}</p>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                  Booking {formatEventTime(item.startsAt)} · {item.side === 'staff' ? 'Staff scan' : 'Student pass'} ({item.action === 'in' ? 'check-in' : 'check-out'})
                </p>
                <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                  Received {formatEventTime(item.receivedAt)} · Reason code: {item.code ?? 'flagged'}
                </p>
              </div>
              <Tag tone="caution">Needs review</Tag>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                value={notes[item.id] ?? ''}
                onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                placeholder="Reason for the record (e.g. verified ID in person)"
                aria-label={`Review note for ${item.studentName}`}
                maxLength={300}
                className="flex-1"
              />
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  size="sm"
                  loading={busyId === item.id}
                  disabled={busyId !== null}
                  onClick={() => void decide(item.id, true)}
                >
                  Approve
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={busyId === item.id}
                  disabled={busyId !== null}
                  onClick={() => void decide(item.id, false)}
                >
                  Decline
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
