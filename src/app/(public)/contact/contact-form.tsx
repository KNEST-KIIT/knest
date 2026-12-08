'use client'

import { formRequest } from '@/lib/form-request'
import { useClientReady } from '@/lib/use-client-ready'

import { useRef, useState } from 'react'
import { Alert, Field, Input, Select, Textarea } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'
import { ENQUIRY_TOPICS, MAX_ENQUIRY_MESSAGE } from '@/server/enquiries/validation'

type FieldErrors = {
  name?: string
  email?: string
  message?: string
}

export function ContactForm({
  turnstileSiteKey,
  initialTopic = 'general',
  initialMessage = '',
  initialName = '',
  initialEmail = '',
}: {
  turnstileSiteKey: string
  initialTopic?: string
  initialMessage?: string
  initialName?: string
  initialEmail?: string
}) {
  const ready = useClientReady()
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const email = String(form.get('email') ?? '').trim()
    const message = String(form.get('message') ?? '').trim()

    const nextErrors: FieldErrors = {}
    if (name.length < 2) nextErrors.name = 'Enter your name (at least 2 characters).'
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Enter a valid email address.'
    if (message.length < 10) nextErrors.message = 'Write at least 10 characters so the team knows how to help.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setError('Check the highlighted fields and try again.')
      if (nextErrors.name) nameRef.current?.focus()
      else if (nextErrors.email) emailRef.current?.focus()
      else if (nextErrors.message) messageRef.current?.focus()
      return
    }

    setPending(true)
    setError(null)
    setFieldErrors({})
    const res = await formRequest('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        topic: form.get('topic'),
        message,
        website: form.get('website'),
        turnstileToken: captchaToken,
      }),
    }).catch(() => null)
    const data = await res?.json().catch(() => ({}))
    if (!res?.ok) {
      setError(data?.error ?? 'We couldn’t send that. Check your connection and try again.')
      setPending(false)
      setCaptchaToken(null)
      setCaptchaReset((n) => n + 1)
      return
    }
    setSent(true)
    setPending(false)
  }

  if (sent) {
    return (
      <div role="status" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 sm:p-8">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--color-ink)]">Thanks, we’ve got your message.</h2>
        <p className="mt-3 text-[var(--color-ink-soft)]">
          The KNEST team will read it and reply to the email address you provided. You can close this page.
        </p>
      </div>
    )
  }

  return (
    <form method="post" onSubmit={onSubmit} noValidate aria-busy={pending} className="flex min-w-0 flex-col gap-5">
      <Field label="Your name" error={fieldErrors.name}>
        {(props) => (
          <Input
            {...props}
            ref={nameRef}
            name="name"
            defaultValue={initialName}
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
            onChange={() => fieldErrors.name && setFieldErrors((p) => ({ ...p, name: undefined }))}
          />
        )}
      </Field>
      <Field label="Email address" error={fieldErrors.email}>
        {(props) => (
          <Input
            {...props}
            ref={emailRef}
            name="email"
            type="email"
            defaultValue={initialEmail}
            autoComplete="email"
            required
            maxLength={254}
            onChange={() => fieldErrors.email && setFieldErrors((p) => ({ ...p, email: undefined }))}
          />
        )}
      </Field>
      <Field label="What is this about?">
        {(props) => (
          <Select {...props} name="topic" required defaultValue={initialTopic}>
            {ENQUIRY_TOPICS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Your message" hint={`Up to ${MAX_ENQUIRY_MESSAGE} characters.`} error={fieldErrors.message}>
        {(props) => (
          <Textarea
            {...props}
            ref={messageRef}
            name="message"
            defaultValue={initialMessage}
            required
            minLength={10}
            maxLength={MAX_ENQUIRY_MESSAGE}
            rows={6}
            onChange={() => fieldErrors.message && setFieldErrors((p) => ({ ...p, message: undefined }))}
          />
        )}
      </Field>

      {/* Honeypot: invisible to people and to screen readers, tempting to bots. */}
      <div aria-hidden="true" className="sr-only">
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <TurnstileWidget siteKey={turnstileSiteKey} action="contact" onToken={setCaptchaToken} resetSignal={captchaReset} />

      <Button type="submit" size="lg" loading={pending} disabled={!ready || captchaPending}>
        {pending ? 'Sending…' : 'Send message'}
      </Button>
    </form>
  )
}
