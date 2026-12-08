'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, ButtonLink, Field, LiveRegion, StatusBadge, Textarea } from '@/components/ui'
import { INTRO_LIMITS, INTRO_STATUS_LABELS, type IntroStatus } from '@/lib/community/cofounder'
import { formRequest } from '@/lib/form-request'

type Connection = { id: string; status: IntroStatus; direction: 'sent' | 'received'; closed: boolean } | null

const STATUS_CONFIG = {
  requested: { label: INTRO_STATUS_LABELS.requested, tone: 'caution' as const },
  accepted: { label: INTRO_STATUS_LABELS.accepted, tone: 'positive' as const },
  declined: { label: INTRO_STATUS_LABELS.declined, tone: 'neutral' as const },
  withdrawn: { label: INTRO_STATUS_LABELS.withdrawn, tone: 'neutral' as const },
}

/**
 * What a member can do on another member's card: send one intro with a short note, or see where it stands.
 * The note is the whole pitch, so it is asked for up front and counted as the member types.
 */
export function IntroAction({ memberId, memberName, connection }: { memberId: string; memberName: string; connection: Connection }) {
  const router = useRouter()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [sent, setSent] = useState(false)

  if (connection?.status === 'accepted') {
    return connection.closed ? <StatusBadge status="accepted" config={STATUS_CONFIG} variant="pill" /> : <ButtonLink href={`/dashboard/community/messages/${connection.id}`} variant="secondary" size="sm">Message {memberName}</ButtonLink>
  }
  if (connection?.status === 'requested' || sent) {
    if (connection?.direction === 'received') {
      return (
        <ButtonLink href="/dashboard/community/intros" size="sm">
          Answer their intro
        </ButtonLink>
      )
    }
    return (
      <>
        <StatusBadge status="requested" config={STATUS_CONFIG} variant="pill" />
        <LiveRegion message={sent ? `Intro sent to ${memberName}.` : ''} />
      </>
    )
  }
  if (connection?.status === 'declined') return <StatusBadge status="declined" config={STATUS_CONFIG} variant="pill" />

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setPending(true)
    setError(undefined)
    const res = await formRequest('/api/community/intros', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ recipientId: memberId, note }) })
    const data = (await res.json().catch(() => null)) as { error?: string } | null
    setPending(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not send. Try again.')
      return
    }
    setSent(true)
    setOpen(false)
    router.refresh()
  }

  if (!open) {
    return (
      <>
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)} aria-expanded={false} aria-controls={formId}>
          Introduce yourself
        </Button>
        <LiveRegion message={sent ? `Intro sent to ${memberName}.` : ''} />
      </>
    )
  }

  return (
    <form id={formId} onSubmit={send} noValidate aria-busy={pending} className="flex flex-col gap-2" aria-label={`Intro to ${memberName}`}>
      <Field label={`Your note to ${memberName}`} hint={`Say why you want to connect. ${note.trim().length}/${INTRO_LIMITS.noteMax}`} error={error}>
        {(field) => <Textarea {...field} value={note} rows={3} maxLength={INTRO_LIMITS.noteMax + 50} required onChange={(e) => setNote(e.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>
          Send intro
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
