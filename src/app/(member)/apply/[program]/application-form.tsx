'use client'

import { formRequest } from '@/lib/form-request'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Field, Heading, Input, LiveRegion, MultiSelect, SingleSelect, Textarea } from '@/components/ui'
import { effectiveMaxLength, type ApplicationQuestion } from '@/server/applications/types'
import { TurnstileWidget } from '@/components/security/turnstile-widget'
import { applicationResumeIndex, formatApplicationAnswer as formatAnswer } from '@/lib/application-progress'
import { attachedNames, isRejected, pollDelayMs, PENDING_MESSAGE, submissionBlockers, type ClientDocument } from '@/lib/document-scan'
import { MAX_UPLOAD_BYTES } from '@/lib/upload-limits'
import { Icon } from '@/components/ui/icon'

type Props = {
  applicationId: string
  programTitle: string
  questions: ApplicationQuestion[]
  initialAnswers: Record<string, unknown>
  initialDocuments: Record<string, ClientDocument>
  turnstileSiteKey: string
}

/**
 * One line about an attached file's malware check. The state is always in words, never in colour alone, and a file
 * that is still being checked is announced politely so a screen reader hears the outcome without moving focus.
 */
function FileState({ document }: { document: ClientDocument }) {
  if (document.scanStatus === 'pending') {
    return <p role="status" className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">Checking {document.fileName} for malware… {document.message}</p>
  }
  if (document.scanStatus === 'clean') {
    return <p className="text-[length:var(--text-small)] font-medium text-[var(--color-positive)]">Passed the security check: {document.fileName}</p>
  }
  return (
    <p role="alert" className="text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
      Blocked: {document.fileName}. {document.message}
    </p>
  )
}

async function postJSON(url: string, body: unknown) {
  const res = await formRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

/**
 * One question per screen (UX_WIREFRAMES.md §9), the same rhythm onboarding
 * already established. Steps are the program's own question set — nothing
 * here is program-specific in code (spec §18).
 */
export function ApplicationForm({ applicationId, programTitle, questions, initialAnswers, initialDocuments, turnstileSiteKey }: Props) {
  const router = useRouter()
  const resumeIndex = applicationResumeIndex(questions, initialAnswers, attachedNames(initialDocuments))
  const [index, setIndex] = useState(Math.max(0, resumeIndex))
  const [answers, setAnswers] = useState<Record<string, unknown>>(initialAnswers)
  const [savedAnswers, setSavedAnswers] = useState(initialAnswers)
  const [documents, setDocuments] = useState<Record<string, ClientDocument>>(initialDocuments)
  const [announcement, setAnnouncement] = useState('')
  const blockers = submissionBlockers(documents)
  const [pending, setPending] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [reviewing, setReviewing] = useState(resumeIndex === -1)
  const [returnToReview, setReturnToReview] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const total = questions.length
  const question = questions[index]
  const questionMaxLen = question ? effectiveMaxLength(question) : undefined
  function updateAnswer(questionId: string, value: unknown) {
    setFieldError(null)
    setFormError(null)
    setAnswers((previous) => ({ ...previous, [questionId]: value }))
  }
  const headingRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  // True when the last save was refused as invalid input (HTTP 400), as opposed to a network or server failure.
  const lastSaveInvalid = useRef(false)
  const dirty = JSON.stringify(answers) !== JSON.stringify(savedAnswers)

  useEffect(() => {
    if (!pending) {
      if (fieldError) {
        if (inputRef.current) {
          inputRef.current.focus()
        } else {
          alertRef.current?.focus()
        }
      } else if (formError) {
        alertRef.current?.focus()
      }
    }
  }, [fieldError, formError, pending])
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [index, reviewing, submitted])
  useEffect(() => {
    if (!dirty || submitted) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, submitted])

  // While any file is waiting for its malware verdict, ask the server whether it has been decided. The browser never
  // decides anything: it only reports what the database says (quick at first, gentler later).
  const waitingIds = Object.entries(documents).filter(([, d]) => d.scanStatus === 'pending').map(([id]) => id).join('|')
  useEffect(() => {
    if (!waitingIds) return
    let stopped = false
    let attempt = 0
    let timer: ReturnType<typeof setTimeout>
    const check = async () => {
      for (const questionId of waitingIds.split('|')) {
        const res = await fetch(`/api/applications/${applicationId}/documents/${questionId}/status`, { cache: 'no-store' }).catch(() => null)
        if (stopped || !res) continue
        if (res.status === 401) {
          window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
          return
        }
        if (!res.ok) continue
        const data = (await res.json().catch(() => null)) as ClientDocument | null
        if (!data || data.scanStatus === 'pending') continue
        setDocuments((previous) => (previous[questionId] ? { ...previous, [questionId]: { fileName: data.fileName, scanStatus: data.scanStatus, message: data.message } } : previous))
        setAnnouncement(data.scanStatus === 'clean' ? `${data.fileName} passed the security check.` : `${data.fileName} did not pass the security check. ${data.message}`)
      }
      attempt += 1
      if (!stopped) timer = setTimeout(check, pollDelayMs(attempt))
    }
    timer = setTimeout(check, pollDelayMs(0))
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [waitingIds, applicationId])

  async function saveCurrent(): Promise<boolean> {
    if (!question) return true
    if (question.fieldType === 'file') {
      setFieldError(null)
      setFormError(null)
      return true
    } // documents save on selection, not on continue

    setPending(true)
    setFieldError(null)
    setFormError(null)
    const result = await postJSON(`/api/applications/${applicationId}/answer`, {
      questionId: question.id,
      value: answers[question.id] ?? (question.fieldType === 'multiselect' ? [] : ''),
    })
    setPending(false)
    lastSaveInvalid.current = result.status === 400

    if (result.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return false
    }
    if (!result.ok) {
      const err = result.data.error ?? 'Something went wrong.'
      if (result.status === 400) {
        setFieldError(err)
      } else {
        setFormError(err)
      }
      return false
    }
    setLastSaved(new Date())
    const savedValue = answers[question.id] ?? (question.fieldType === 'multiselect' ? [] : '')
    setAnswers((previous) => ({ ...previous, [question.id]: savedValue }))
    setSavedAnswers((previous) => ({ ...previous, [question.id]: savedValue }))
    return true
  }

  async function next() {
    const saved = await saveCurrent()
    if (!saved) return
    if (returnToReview || index === total - 1) { setReturnToReview(false); setReviewing(true) }
    else setIndex((i) => i + 1)
  }

  async function uploadFile(file: File) {
    if (!question) return
    if (file.size > MAX_UPLOAD_BYTES) {
      setFieldError('That file is over 10 MB. Try compressing it.')
      setFormError(null)
      return
    }
    setPending(true)
    setFieldError(null)
    setFormError(null)
    const form = new FormData()
    form.append('file', file)
    form.append('questionId', question.id)
    const res = await formRequest(`/api/applications/${applicationId}/documents`, { method: 'POST', body: form })
    const data = await res.json().catch(() => ({}))
    setPending(false)

    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return
    }
    if (!res.ok) {
      const err = data.error ?? 'That upload failed.'
      if (res.status === 400) {
        setFieldError(err)
      } else {
        setFormError(err)
      }
      return
    }
    // 202: stored and waiting for its malware check. It cannot be opened or submitted until the check passes.
    setDocuments((prev) => ({ ...prev, [question.id]: { fileName: file.name, scanStatus: 'pending', message: PENDING_MESSAGE } }))
    setAnnouncement(`${file.name} was received and is being checked for malware.`)
    setLastSaved(new Date())
  }

  async function removeFile(questionId: string) {
    setPending(true)
    setFieldError(null)
    setFormError(null)
    const res = await formRequest(`/api/applications/${applicationId}/documents/${questionId}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    setPending(false)
    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return
    }
    if (!res.ok) {
      setFormError(data.error ?? 'We could not remove that file.')
      return
    }
    setDocuments((previous) => {
      const { [questionId]: removed, ...rest } = previous
      if (removed) setAnnouncement(`${removed.fileName} was removed.`)
      return rest
    })
  }

  async function submit() {
    setPending(true)
    setFieldError(null)
    setFormError(null)
    const res = await formRequest(`/api/applications/${applicationId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstileToken: captchaToken }),
    })
    const data = await res.json().catch(() => ({}))
    setPending(false)

    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return
    }
    if (!res.ok) {
      if (data.code === 'already-submitted') {
        setSubmitted(true)
        return
      }
      if (data.code === 'verify-required') {
        router.push(`/verify?next=${encodeURIComponent(window.location.pathname)}`)
        return
      }
      setFormError(data.error ?? 'Something went wrong.')
      // A Turnstile token is single-use: ask for a fresh one.
      setCaptchaToken(null)
      setCaptchaReset((n) => n + 1)
      return
    }
    setSubmitted(true)
  }

  /**
   * Saves the current answer before the person leaves it. An answer the server refuses as invalid (a cleared
   * required field, a bad URL) must not trap them here: their last saved answer is still safe, so the bad
   * edit is dropped and they may go. A network or server failure still keeps them on the page, because
   * leaving would lose what they typed.
   */
  async function saveBeforeLeaving(): Promise<boolean> {
    if (!dirty) return true
    if (await saveCurrent()) return true
    if (!lastSaveInvalid.current || !question) return false
    setAnswers((previous) => {
      const next = { ...previous }
      if (question.id in savedAnswers) next[question.id] = savedAnswers[question.id]
      else delete next[question.id]
      return next
    })
    setFieldError(null)
    setFormError(null)
    return true
  }

  async function saveAndLeave() {
    if (!(await saveBeforeLeaving())) return
    router.push('/dashboard/applications')
  }

  async function back() {
    if (!(await saveBeforeLeaving())) return
    setFieldError(null)
    setFormError(null)
    setIndex((previous) => previous - 1)
  }

  const canContinue = useMemo(() => {
    if (!question) return true
    // A rejected file must be replaced or removed before moving on, even for an optional question.
    if (question.fieldType === 'file' && documents[question.id] && isRejected(documents[question.id]!.scanStatus)) return false
    if (question.required === false) return true
    // A file that is still being checked counts: the person has done their part and can carry on to the next question.
    if (question.fieldType === 'file') return Boolean(documents[question.id])
    const value = answers[question.id]
    if (question.fieldType === 'multiselect') return Array.isArray(value) && value.length > 0
    return typeof value === 'string' && value.trim().length > 0
  }, [question, answers, documents])

  if (submitted) {
    return (
      <div>
        <Heading ref={headingRef} tabIndex={-1} as="h1" size="title" className="outline-none">
          Your application is in.
        </Heading>
        <p className="mt-4 text-[var(--color-ink-soft)]">
          We&rsquo;ve got it. Here&rsquo;s what happens next: our team reads every application, and
          you&rsquo;ll hear from us. You can track the status any time from your dashboard. A confirmation is
          on its way to your inbox. Your answers and updates are kept together in your application.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Button onClick={() => router.push(`/dashboard/applications/${applicationId}`)}>Track your application</Button>
          <Button variant="secondary" onClick={() => router.push('/dashboard')}>
            Back to dashboard
          </Button>
        </div>
      </div>
    )
  }

  if (reviewing) {
    return (
      <div>
        <p className="mb-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Before you submit</p>
        <Heading ref={headingRef} tabIndex={-1} as="h1" size="title" className="outline-none">
          Have a last look.
        </Heading>
        <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
          Your draft is saved. Check each answer before sending it to the team. You won&rsquo;t be able to edit after submitting.
        </p>
        {total === 0 && <p className="mt-4">This program has no additional questions. Submitting sends your application to the team using your account details.</p>}

        <div className="mt-8 flex flex-col divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
          {questions.map((q, i) => (
            <div key={q.id} className="flex items-start justify-between gap-4 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-muted)]">{q.label}</p>
                {q.fieldType === 'file' ? (
                  documents[q.id] ? (
                    documents[q.id]!.scanStatus === 'clean' ? (
                      <p className="mt-1 break-words"><a className="text-[var(--color-signal)] underline" href={`/api/applications/${applicationId}/documents/${q.id}`}>{documents[q.id]!.fileName} — download to check</a></p>
                    ) : (
                      <div className="mt-1 break-words"><FileState document={documents[q.id]!} /></div>
                    )
                  ) : (
                    <p className="mt-1 break-words">Not provided</p>
                  )
                ) : (
                  <p className="mt-1 break-words">{formatAnswer(answers[q.id], q.options)}</p>
                )}
              </div>
              <button
                type="button"
                disabled={pending}
                aria-label={`Edit ${q.label}`}
                onClick={() => {
                  setReviewing(false)
                  setReturnToReview(true)
                  setFieldError(null)
                  setFormError(null)
                  setIndex(i)
                }}
                className="inline-flex min-h-[2.75rem] shrink-0 items-center px-2 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-signal)]"
              >
                Edit
              </button>
            </div>
          ))}
        </div>

        {formError && (
          <div ref={alertRef} tabIndex={-1} role="alert" className="mt-4 p-3.5 rounded-[var(--radius-sm)] bg-[var(--color-critical)]/10 border border-[var(--color-critical)]/20 text-xs font-medium text-[var(--color-critical)] outline-none flex items-start gap-2">
            <svg className="size-[1rem] shrink-0 mt-0.5 text-[var(--color-critical)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{formError}</span>
          </div>
        )}
        {blockers.waiting.length > 0 && (
          <p role="status" className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            Waiting for the malware check on {blockers.waiting.join(', ')}. You can submit as soon as it passes; this page updates by itself.
          </p>
        )}
        {blockers.rejected.length > 0 && (
          <p role="alert" className="mt-4 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
            {blockers.rejected.join(', ')} did not pass the security check. Use Edit to remove it or upload a different file, then submit.
          </p>
        )}
        {formError && (
          <button
            type="button"
            disabled={pending}
            onClick={() => router.push(`/dashboard/applications/${applicationId}`)}
            className="mt-3 inline-flex min-h-[2.75rem] items-center text-[length:var(--text-small)] underline text-[var(--color-ink-soft)] hover:text-[var(--color-signal)]"
          >
            Check current application status
          </button>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-4">
          {total > 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setReviewing(false)
                setFieldError(null)
                setFormError(null)
              }}
              className="inline-flex min-h-[2.75rem] items-center gap-1.5 pr-3 text-[length:var(--text-small)] font-medium hover:text-[var(--color-signal)]"
            >
              <Icon name="arrow-left" className="size-[1rem]" /> Back
            </button>
          )}
          <Button onClick={submit} loading={pending} disabled={captchaPending || blockers.waiting.length > 0 || blockers.rejected.length > 0}>
            {pending ? 'Submitting…' : 'Submit application'}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={saveAndLeave}>Save and exit</Button>
        </div>
        <div className="mt-4">
          <TurnstileWidget siteKey={turnstileSiteKey} action="application-submit" onToken={setCaptchaToken} resetSignal={captchaReset} />
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            Apply to {programTitle} — Section {index + 1} of {total}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 sm:max-w-[45%] sm:justify-end">
          <p role="status" className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{dirty ? 'Unsaved changes' : lastSaved || Object.keys(savedAnswers).length || Object.keys(documents).length ? 'Draft saved' : 'Save each answer to keep your progress'}</p>
          <button type="button" disabled={pending} onClick={saveAndLeave} className="inline-flex min-h-[2.75rem] items-center px-2 text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline">Save and exit</button>
        </div>
      </div>
      {/* Announced separately from the visible indicator above: the visible
          text alone doesn't reliably reach a screen reader user whose focus
          is still in the field they just filled in. */}
      <LiveRegion message={announcement || (dirty ? 'Unsaved changes.' : lastSaved ? 'Answer saved.' : '')} />
      <div role="progressbar" aria-label="Application questions" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index + 1} className="h-1 w-full rounded-full bg-[var(--color-paper-soft)]">
        <div
          className="h-1 rounded-full bg-[var(--color-signal)] transition-[width] duration-300"
          style={{ width: `${((index + 1) / total) * 100}%` }}
        />
      </div>

      {question && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (canContinue && !pending) void next()
          }}
          noValidate
          className="mt-8"
        >
          <Heading ref={headingRef} tabIndex={-1} as="h1" size="title" className="outline-none">
            {question.label}
          </Heading>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">{question.required === false ? 'Optional — you can leave this blank.' : 'Required'}</p>
          {question.helpText && <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{question.helpText}</p>}

          <fieldset disabled={pending} className="mt-6 min-w-0" aria-label={question.label}>
            {(question.fieldType === 'text' || question.fieldType === 'url') && (
              <Field
                label="Your answer"
                optional={question.required === false}
                error={fieldError ?? undefined}
                hint={questionMaxLen ? `${String(answers[question.id] ?? '').length} of ${questionMaxLen} characters` : undefined}
              >
                {(p) => (
                  <Input
                    {...p}
                    ref={inputRef as React.Ref<HTMLInputElement>}
                    type={question.fieldType === 'url' ? 'url' : 'text'}
                    value={(answers[question.id] as string) ?? ''}
                    maxLength={questionMaxLen ?? undefined}
                    onChange={(e) => updateAnswer(question.id, e.target.value)}
                  />
                )}
              </Field>
            )}

            {question.fieldType === 'textarea' && (
              <Field
                label="Your answer"
                optional={question.required === false}
                error={fieldError ?? undefined}
                hint={questionMaxLen ? `${String(answers[question.id] ?? '').length} of ${questionMaxLen} characters` : undefined}
              >
                {(p) => (
                  <Textarea
                    {...p}
                    ref={inputRef as React.Ref<HTMLTextAreaElement>}
                    value={(answers[question.id] as string) ?? ''}
                    maxLength={questionMaxLen ?? undefined}
                    onChange={(e) => updateAnswer(question.id, e.target.value)}
                  />
                )}
              </Field>
            )}

            {question.fieldType === 'select' && (
              <SingleSelect
                label={question.label}
                options={(question.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
                value={(answers[question.id] as string) ?? null}
                onChange={(v) => updateAnswer(question.id, v)}
              />
            )}

            {question.fieldType === 'multiselect' && (
              <MultiSelect
                label={question.label}
                options={(question.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
                value={(answers[question.id] as string[]) ?? []}
                onChange={(v) => updateAnswer(question.id, v)}
              />
            )}

            {question.fieldType === 'file' && (
              <div>
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed border-[var(--color-line-strong)] px-6 py-10 text-center hover:border-[var(--color-signal)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-signal)]">
                  <span className="text-[length:var(--text-small)]">
                    {pending ? 'Uploading…' : documents[question.id] ? `${documents[question.id]!.fileName} — choose a replacement` : 'Choose a file'}
                  </span>
                  <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                    PDF, DOCX or PPTX. Up to 10 MB. Every file is checked for malware before it can be submitted.
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.pptx"
                    className="sr-only"
                    aria-label={question.label}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) uploadFile(file)
                      e.target.value = ''
                    }}
                  />
                </label>
                {documents[question.id] && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 break-words"><FileState document={documents[question.id]!} /></div>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => removeFile(question.id)}
                      className="inline-flex min-h-[2.75rem] items-center text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4"
                    >
                      Remove file
                    </button>
                  </div>
                )}
              </div>
            )}
          </fieldset>

          {!['text', 'url', 'textarea'].includes(question.fieldType) && fieldError && (
            <div ref={alertRef} tabIndex={-1} role="alert" className="mt-4 p-3 rounded-[var(--radius-sm)] bg-[var(--color-critical)]/10 border border-[var(--color-critical)]/20 text-xs font-medium text-[var(--color-critical)] outline-none">
              {fieldError}
            </div>
          )}

          {formError && (
            <div ref={alertRef} tabIndex={-1} role="alert" className="mt-4 p-3.5 rounded-[var(--radius-sm)] bg-[var(--color-critical)]/10 border border-[var(--color-critical)]/20 text-xs font-medium text-[var(--color-critical)] flex items-start gap-2 outline-none">
              <svg className="size-[1rem] shrink-0 mt-0.5 text-[var(--color-critical)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{formError}</span>
            </div>
          )}

          <div className="mt-10 flex items-center justify-between">
            {index > 0 ? (
              <button type="button" disabled={pending} onClick={back} className="inline-flex min-h-[2.75rem] items-center gap-1.5 pr-3 text-[length:var(--text-small)] font-medium hover:text-[var(--color-signal)]">
                <Icon name="arrow-left" className="size-[1rem]" /> Back
              </button>
            ) : (
              <span />
            )}
            <Button type="submit" loading={pending} disabled={!canContinue}>
              {pending ? 'Saving…' : returnToReview ? 'Save and return to review' : 'Save & continue'}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
