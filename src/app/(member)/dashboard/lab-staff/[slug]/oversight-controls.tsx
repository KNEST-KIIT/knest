'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Tag, Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Icon } from '@/components/ui/icon'
import { formRequest } from '@/lib/form-request'

type Task = { id: string; canComplete: boolean; title: string; details: string | null; dueOn: string | null; assigneeName: string | null; assignedTo: string | null; done: boolean; doneBy: string | null; doneOn: string | null; overdue: boolean }
type Person = { userId: string; label: string }

/** One POST to the lab's management endpoint. The server's own message is shown when it refuses. */
async function manage(slug: string, body: unknown): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  const res = await formRequest(`/api/labs/${slug}/manage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  return res.ok ? { ok: true, data } : { ok: false, error: data?.error ?? 'That did not go through. Try again.' }
}

/**
 * A lab's tasks. Everyone on the lab's staff sees them and can mark the ones that are theirs (or for the whole
 * lab) done; an administrator also sets and removes them. A task past its date and not done is flagged in words,
 * not only in colour.
 */
export function LabTasks({ slug, tasks, staff, isAdmin }: { slug: string; tasks: Task[]; staff: Person[]; isAdmin: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Task | null>(null)
  const open = tasks.filter((t) => !t.done)
  const finished = tasks.filter((t) => t.done)

  async function run(id: string, body: unknown) {
    setBusy(id)
    setError(null)
    const result = await manage(slug, body)
    setBusy(null)
    if (!result.ok) {
      setError(result.error ?? null)
      return false
    }
    router.refresh()
    return true
  }

  async function add(form: HTMLFormElement) {
    const f = new FormData(form)
    setAdding(true)
    const ok = await run('add', {
      action: 'task-add',
      task: { title: f.get('title'), details: f.get('details') || null, dueOn: f.get('dueOn') || null, assignedTo: f.get('assignedTo') || null },
    })
    setAdding(false)
    if (ok) form.reset()
  }

  const row = (task: Task) => (
    <li key={task.id} className="flex flex-wrap items-start gap-3 py-3">
      <label className="mt-0.5 flex min-h-[2.75rem] items-center">
        <input
          type="checkbox"
          className="size-5"
          checked={task.done}
          disabled={busy === task.id || !task.canComplete}
          aria-label={task.done ? `Reopen: ${task.title}` : `Mark done: ${task.title}`}
          onChange={() => run(task.id, { action: 'task-done', taskId: task.id, done: !task.done })}
        />
      </label>
      <div className="min-w-0 flex-1 basis-60">
        <p className={`text-[length:var(--text-small)] font-semibold [overflow-wrap:anywhere] ${task.done ? 'text-[var(--color-ink-muted)] line-through' : ''}`}>{task.title}</p>
        {task.details && <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{task.details}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
          {task.assigneeName ? <span>For {task.assigneeName}</span> : <span>For the whole lab</span>}
          {task.dueOn && !task.done && <span>Due {task.dueOn}</span>}
          {task.overdue && <Tag tone="critical">Overdue</Tag>}
          {task.done && <span>Done{task.doneBy ? ` by ${task.doneBy}` : ''}{task.doneOn ? ` on ${task.doneOn}` : ''}</span>}
        </p>
      </div>
      {isAdmin && (
        <Button type="button" size="sm" variant="ghost" disabled={busy === task.id} onClick={() => setRemoving(task)}>
          Remove
        </Button>
      )}
    </li>
  )

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {tasks.length === 0 ? (
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{isAdmin ? 'No tasks yet. Set the first one below.' : 'No tasks have been set for this lab.'}</p>
      ) : (
        <>
          {open.length > 0 && <ul className="divide-y divide-[var(--color-line)]">{open.map(row)}</ul>}
          {open.length === 0 && (
            <p className="flex items-center gap-2 text-[length:var(--text-small)] font-medium">
              <Icon name="circle-check" className="size-[1.125rem] text-[var(--color-positive)]" /> Everything is done.
            </p>
          )}
          {finished.length > 0 && (
            <details className="text-[length:var(--text-small)]">
              <summary className="cursor-pointer font-medium text-[var(--color-ink-soft)]">Finished ({finished.length})</summary>
              <ul className="mt-1 divide-y divide-[var(--color-line)]">{finished.map(row)}</ul>
            </details>
          )}
        </>
      )}

      {isAdmin && (
        <form
          className="grid gap-3 border-t border-[var(--color-line)] pt-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add(event.currentTarget)
          }}
        >
          <div className="sm:col-span-2">
            <Field label="New task">{(props) => <Input {...props} name="title" required maxLength={120} placeholder="For example: Calibrate the 3D printers" />}</Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Details" optional>
              {(props) => <Textarea {...props} name="details" rows={2} maxLength={1000} />}
            </Field>
          </div>
          <Field label="Due date" optional>
            {(props) => <Input {...props} name="dueOn" type="date" />}
          </Field>
          <Field label="For" optional>
            {(props) => (
              <Select {...props} name="assignedTo" defaultValue="">
                <option value="">The whole lab</option>
                {staff.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" loading={adding}>
              Set task
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={removing !== null}
        title="Remove this task?"
        description={removing ? `“${removing.title}” is removed for good, whether or not it was done.` : ''}
        confirmLabel="Remove task"
        tone="danger"
        pending={busy !== null}
        error={removing ? error : null}
        onConfirm={async () => {
          if (removing && (await run(removing.id, { action: 'task-delete', taskId: removing.id }))) setRemoving(null)
        }}
        onCancel={() => {
          setRemoving(null)
          setError(null)
        }}
      />
    </div>
  )
}

type Message = { id: string; kind: 'reminder' | 'warning'; message: string; sentAt: string; recipientCount: number; sentBy: string | null }

/** An administrator's reminders and warnings to the lab's staff, and what has been said before. */
export function LabMessages({ slug, messages, isAdmin }: { slug: string; messages: Message[]; isAdmin: boolean }) {
  const router = useRouter()
  const [kind, setKind] = useState<'reminder' | 'warning'>('reminder')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [sentTo, setSentTo] = useState<number | null>(null)

  async function send() {
    setBusy(true)
    setError(null)
    const result = await manage(slug, { action: 'message-send', message: { kind, message: text } })
    setBusy(false)
    if (!result.ok) return setError(result.error ?? null)
    setSentTo(Number(result.data?.recipients ?? 0))
    setText('')
    setConfirming(false)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-4">
      {isAdmin && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setSentTo(null)
            setConfirming(true)
          }}
        >
          <fieldset className="flex flex-wrap gap-4 text-[length:var(--text-small)]">
            <legend className="mb-1 font-medium">Send a</legend>
            {(['reminder', 'warning'] as const).map((k) => (
              <label key={k} className="flex min-h-[2.75rem] items-center gap-2">
                <input type="radio" name="kind" className="size-5" checked={kind === k} onChange={() => setKind(k)} />
                {k === 'reminder' ? 'Reminder' : 'Warning'}
              </label>
            ))}
          </fieldset>
          <Field label="Message" hint="It reaches the lab's head and assistants as a notice and an email.">
            {(props) => <Textarea {...props} rows={3} maxLength={1000} required value={text} onChange={(event) => setText(event.target.value)} />}
          </Field>
          {error && !confirming && <Alert tone="error">{error}</Alert>}
          {sentTo !== null && (
            <p role="status" className="text-[length:var(--text-small)] font-medium">
              Sent to {sentTo} {sentTo === 1 ? 'person' : 'people'}.
            </p>
          )}
          <div>
            <Button type="submit" variant={kind === 'warning' ? 'danger' : 'primary'} disabled={text.trim().length < 3}>
              Send {kind}
            </Button>
          </div>
        </form>
      )}

      {messages.length === 0 ? (
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Nothing has been sent to this lab yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--color-line)]">
          {messages.map((m) => (
            <li key={m.id} className="py-3 text-[length:var(--text-small)]">
              <p className="flex flex-wrap items-center gap-2">
                <Tag tone={m.kind === 'warning' ? 'critical' : 'caution'}>{m.kind === 'warning' ? 'Warning' : 'Reminder'}</Tag>
                <span className="text-[var(--color-ink-muted)]">
                  {m.sentAt}
                  {m.sentBy ? ` by ${m.sentBy}` : ''} · to {m.recipientCount}
                </span>
              </p>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.message}</p>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirming}
        title={kind === 'warning' ? 'Send this warning?' : 'Send this reminder?'}
        description="It goes to everyone on this lab's staff now, by notice and by email, and stays on the lab's record."
        confirmLabel={kind === 'warning' ? 'Send warning' : 'Send reminder'}
        tone={kind === 'warning' ? 'danger' : 'primary'}
        pending={busy}
        error={confirming ? error : null}
        onConfirm={send}
        onCancel={() => {
          setConfirming(false)
          setError(null)
        }}
      />
    </div>
  )
}
