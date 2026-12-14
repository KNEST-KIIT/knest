'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { formRequest } from '@/lib/form-request'

type Choice = { id: string; name: string }
type Choices = { rooms: Choice[]; events: Choice[]; hackathons: Choice[]; programs: Choice[] }
type Preview = { count: number; sample: string[]; unmatched: string[]; label: string; broad: boolean }

const MAX_BODY = 5000

/** The kinds of member a notice can be aimed at (the platform roles). */
const ROLE_OPTIONS = [
  { value: 'student', label: 'Students' },
  { value: 'founder', label: 'Founders' },
  { value: 'mentor', label: 'Mentors' },
  { value: 'alumni', label: 'Alumni' },
  { value: 'investor', label: 'Investors' },
  { value: 'partner', label: 'Partners' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'other', label: 'Other members' },
]

const AUDIENCE_OPTIONS = [
  { value: 'everyone', label: 'Everyone on KNEST' },
  { value: 'roles', label: 'Chosen kinds of member (students, mentors, alumni...)' },
  { value: 'all_students', label: 'All students' },
  { value: 'program_applicants', label: 'Applicants to a program' },
  { value: 'room', label: 'Students in an incubation room' },
  { value: 'event', label: 'People registered for an event' },
  { value: 'hackathon', label: 'Participants of a hackathon' },
  { value: 'selected', label: 'Chosen people, by email address' },
]

/**
 * Write a notice, see exactly who it reaches, and send it. The recipient count updates as the audience changes
 * and comes from the same code that does the sending, so the number on screen is the number who will be mailed.
 * Sending always passes through a confirmation that repeats the count.
 */
export function NoticeComposer({ choices, initialAudience, initialRef }: { choices: Choices; initialAudience?: string; initialRef?: string }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState(AUDIENCE_OPTIONS.some((o) => o.value === initialAudience) ? (initialAudience as string) : 'all_students')
  const [ref, setRef] = useState(initialRef ?? '')
  const [emails, setEmails] = useState('')
  const [sendEmail, setSendEmail] = useState(true)
  const [preview, setPreview] = useState<{ key: string; value: Preview | null; error: string | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The draft made for the current wording, so choosing "Not yet" and then reviewing again does not make a second one.
  const [draft, setDraft] = useState<{ id: string; key: string } | null>(null)
  const [confirming, setConfirming] = useState(false)

  const key = `${audience}|${ref}|${emails}`
  const contentKey = JSON.stringify([title, body, sendEmail, audience, ref, emails])
  const audiencePayload = { audience, audienceRef: ref, audienceEmails: emails }
  const needsRef = audience === 'room' || audience === 'event' || audience === 'hackathon' || audience === 'program_applicants'
  const incomplete = (needsRef && !ref) || (audience === 'selected' && !emails.trim()) || (audience === 'roles' && !ref)
  const current = preview && preview.key === key ? preview : null

  // Count the audience after a short pause, and ignore an answer that a newer choice has overtaken.
  useEffect(() => {
    if (incomplete) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await formRequest('/api/admin/notices/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audience, audienceRef: ref, audienceEmails: emails }), signal: controller.signal })
        const data = await res.json().catch(() => ({}))
        setPreview({ key, value: res.ok ? (data as Preview) : null, error: res.ok ? null : (data?.error ?? 'We could not work out who that reaches.') })
      } catch {
        // superseded or offline: the next change tries again
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [audience, ref, emails, key, incomplete])

  const refChoices = audience === 'room' ? choices.rooms : audience === 'event' ? choices.events : audience === 'hackathon' ? choices.hackathons : audience === 'program_applicants' ? choices.programs : []
  const pickedRoles = audience === 'roles' ? ref.split(',').filter(Boolean) : []
  const broad = Boolean(current?.value?.broad)
  const reviewedCount = current?.value?.count ?? 0
  const canReview = title.trim().length >= 3 && body.trim().length > 0 && Boolean(current?.value && current.value.count > 0)

  async function review() {
    // Say what is missing instead of greying the button out without a reason.
    if (!canReview) {
      setError(title.trim().length < 3 ? 'Give the notice a title of at least 3 characters.' : !body.trim() ? 'Write the message.' : 'Choose an audience that reaches at least one person.')
      return
    }
    if (draft && draft.key === contentKey) {
      setConfirming(true)
      return
    }
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/admin/notices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body, sendEmail, ...audiencePayload }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setDraft({ id: data.id, key: contentKey })
    setConfirming(true)
  }

  async function send() {
    if (!draft) return
    setBusy(true)
    setError(null)
    const res = await formRequest(`/api/admin/notices/${draft.id}/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmedCount: reviewedCount }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not send.')
    router.push(`/admin/notices/${draft.id}`)
    router.refresh()
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Field label="Title" hint="Shown as the notice heading and as the email subject.">
          {(props) => <Input {...props} required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />}
        </Field>
        <Field label="Message" hint={`${body.length} of ${MAX_BODY} characters. Plain text; line breaks are kept.`}>
          {(props) => <Textarea {...props} rows={10} maxLength={MAX_BODY} value={body} onChange={(event) => setBody(event.target.value)} />}
        </Field>
      </div>

      <div className="flex flex-col gap-4">
        <Field label="Who is it for">
          {(props) => (
            <Select
              {...props}
              value={audience}
              onChange={(event) => {
                setAudience(event.target.value)
                setRef('')
              }}
            >
              {AUDIENCE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        {needsRef && (
          <Field label={audience === 'room' ? 'Incubation room' : audience === 'event' ? 'Event' : audience === 'program_applicants' ? 'Program' : 'Hackathon'}>
            {(props) => (
              <Select {...props} value={ref} onChange={(event) => setRef(event.target.value)}>
                <option value="">Choose one</option>
                {refChoices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}

        {audience === 'roles' && (
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium">Which kinds of member</legend>
            {ROLE_OPTIONS.map((o) => (
              <label key={o.value} className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)]">
                <input
                  type="checkbox"
                  className="size-[1.5rem] accent-[var(--color-signal)]"
                  checked={pickedRoles.includes(o.value)}
                  onChange={(event) => setRef((event.target.checked ? [...pickedRoles, o.value] : pickedRoles.filter((r) => r !== o.value)).join(','))}
                />
                {o.label}
              </label>
            ))}
          </fieldset>
        )}

        {audience === 'selected' && (
          <Field label="Email addresses" hint="Separate with commas, spaces or new lines. Only active accounts with a verified address are reached.">
            {(props) => <Textarea {...props} rows={5} value={emails} onChange={(event) => setEmails(event.target.value)} />}
          </Field>
        )}

        <label className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)]">
          <input type="checkbox" className="size-[1.5rem] accent-[var(--color-signal)]" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} />
          Also send by email
        </label>

        <div role="status" aria-live="polite" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-3 text-[length:var(--text-small)]">
          {incomplete ? (
            <p className="text-[var(--color-ink-muted)]">Choose the audience to see who it reaches.</p>
          ) : !current ? (
            <p className="text-[var(--color-ink-muted)]">Counting...</p>
          ) : current.error ? (
            <p className="text-[var(--color-critical)]">{current.error}</p>
          ) : current.value ? (
            <>
              <p className="font-semibold text-[var(--color-ink)]">
                Reaches {current.value.count} {current.value.count === 1 ? 'person' : 'people'}
              </p>
              <p className="text-[var(--color-ink-soft)]">{current.value.label}</p>
              {current.value.sample.length > 0 && <p className="mt-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Including {current.value.sample.join(', ')}</p>}
              {current.value.unmatched.length > 0 && (
                <p className="mt-2 text-[length:var(--text-micro)] text-[var(--color-ink)]">
                  <strong>{current.value.unmatched.length}</strong> {current.value.unmatched.length === 1 ? 'address does' : 'addresses do'} not match an active, verified account and will be skipped: {current.value.unmatched.slice(0, 3).join(', ')}
                  {current.value.unmatched.length > 3 ? ' and more' : ''}.
                </p>
              )}
            </>
          ) : null}
        </div>

        {error && !confirming && <Alert tone="error">{error}</Alert>}
        <div>
          <Button type="button" loading={busy && !confirming} onClick={review}>
            Review and send
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title={`Send to ${current?.value?.count ?? 0} ${current?.value?.count === 1 ? 'person' : 'people'}?`}
        description={
          <>
            <strong>{title}</strong> will appear in their notifications{sendEmail ? ' and be sent to their email' : ''}. This cannot be taken back.
          </>
        }
        confirmLabel="Send notice"
        typedConfirmation={broad ? { phrase: String(reviewedCount), label: `This reaches a wide audience. Type ${reviewedCount} to confirm you have reviewed the number.` } : undefined}
        cancelLabel="Not yet"
        pending={busy}
        error={confirming ? error : null}
        onConfirm={send}
        onCancel={() => {
          setConfirming(false)
          setError(null)
        }}
      >
        {draft && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">If you choose Not yet, it stays on the Notices list as a draft.</p>}
      </ConfirmDialog>
    </div>
  )
}
