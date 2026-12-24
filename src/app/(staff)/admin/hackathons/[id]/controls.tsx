'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

async function send(
  path: string,
  body: unknown,
  timeoutMs?: number,
): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  const res = await formRequest(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs,
  })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { ok: true, data } : { ok: false, error: data?.error ?? 'That did not save.' }
}

/** Give a judge every submitted project, by email. Judges mark them from their own dashboard. */
export function AssignJudge({ hackathonId }: { hackathonId: string }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setDone(null)
    const result = await send(`/api/admin/hackathons/${hackathonId}/judges`, { email })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setDone(`Assigned ${result.data?.assigned ?? 0} projects to ${email}.`)
    setEmail('')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <Field label="Judge's email address" hint="They need a KNEST account with a verified email. They get every submitted project.">
        {(props) => <Input {...props} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />}
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      {done && (
        <p role="status" className="text-[length:var(--text-small)] font-medium">
          {done}
        </p>
      )}
      <div>
        <Button type="submit" loading={busy}>
          Assign judge
        </Button>
      </div>
    </form>
  )
}

export function RemoveJudge({ hackathonId, judgeUserId, label }: { hackathonId: string; judgeUserId: string; label: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/hackathons/${hackathonId}/judges/remove`, { judgeUserId })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Remove
      </Button>
      <ConfirmDialog
        open={open}
        title="Remove this judge?"
        description={`${label} will no longer see these projects. Marks they have already given are kept.`}
        confirmLabel="Remove judge"
        tone="danger"
        pending={busy}
        error={open ? error : null}
        onConfirm={remove}
        onCancel={() => {
          setOpen(false)
          setError(null)
        }}
      />
    </>
  )
}

/** Take a project out of the ranking, or put it back. Disqualifying asks for a reason, which is kept in the audit trail. */
export function DisqualifyControl({ submissionId, title, disqualified }: { submissionId: string; title: string; disqualified: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(reason: string) {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/hackathons/submissions/${submissionId}/disqualify`, { disqualified: !disqualified, reason })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <Button type="button" size="sm" variant={disqualified ? 'secondary' : 'ghost'} onClick={() => setOpen(true)}>
        {disqualified ? 'Reinstate' : 'Disqualify'}
      </Button>
      <ConfirmDialog
        open={open}
        title={disqualified ? 'Put this project back?' : 'Disqualify this project?'}
        description={disqualified ? `“${title}” will count in the ranking again.` : `“${title}” is removed from the ranking and the gallery. You can reinstate it later.`}
        confirmLabel={disqualified ? 'Reinstate' : 'Disqualify'}
        tone={disqualified ? 'primary' : 'danger'}
        reason={{ label: 'Reason', required: !disqualified, hint: 'Recorded in the audit trail.', maxLength: 500 }}
        pending={busy}
        error={open ? error : null}
        onConfirm={({ reason }) => run(reason)}
        onCancel={() => {
          setOpen(false)
          setError(null)
        }}
      />
    </>
  )
}

/** Ask the AI to suggest marks for one project. The suggestion is advisory and shown beside the judges' marks. */
export function AiReviewButton({ submissionId, again }: { submissionId: string; again?: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    const result = await send(`/api/admin/hackathons/submissions/${submissionId}/ai-review`, {}, 75_000)
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="secondary" loading={busy} onClick={run}>
        {again ? 'Review again' : 'Ask AI'}
      </Button>
      {error && (
        <span role="alert" className="max-w-[16rem] text-[length:var(--text-micro)] text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </div>
  )
}

/** Review up to ten projects that have no AI suggestion yet, one after another. */
export function AiReviewAll({ hackathonId }: { hackathonId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    setNote(null)
    const result = await send(`/api/admin/hackathons/${hackathonId}/ai-review`, {}, 180_000)
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    const done = Number(result.data?.done ?? 0)
    const remaining = Number(result.data?.remaining ?? 0)
    const failed = typeof result.data?.failed === 'string' ? result.data.failed : null
    setNote(`${done} reviewed${remaining > 0 ? `, ${remaining} still to do` : ''}.${failed ? ` Stopped: ${failed}` : ''}`)
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" size="sm" loading={busy} onClick={run}>
        Review all without an AI suggestion
      </Button>
      <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Up to ten at a time. It can take a minute.</p>
      {error && <Alert tone="error">{error}</Alert>}
      {note && (
        <p role="status" className="text-[length:var(--text-small)] font-medium">
          {note}
        </p>
      )}
    </div>
  )
}

/** Gives every judge the projects submitted since they were assigned, and tells them by notice and email. */
export function SyncJudges({ hackathonId }: { hackathonId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    setNote(null)
    const result = await send(`/api/admin/hackathons/${hackathonId}/judges/sync`, {})
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    const added = Number(result.data?.added ?? 0)
    setNote(added === 0 ? 'Every judge already has every submitted project.' : `Gave the judges ${added} more ${added === 1 ? 'project' : 'projects'} and told them.`)
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-2 px-4 pb-4">
      <Button type="button" size="sm" variant="secondary" loading={busy} onClick={run}>
        Give judges new projects
      </Button>
      {error && <Alert tone="error">{error}</Alert>}
      {note && (
        <p role="status" className="text-[length:var(--text-small)]">
          {note}
        </p>
      )}
    </div>
  )
}
