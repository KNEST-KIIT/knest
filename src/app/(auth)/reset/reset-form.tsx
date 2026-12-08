'use client'

import { formRequest } from '@/lib/form-request'
import { useClientReady } from '@/lib/use-client-ready'

import { useRef, useState } from 'react'
import { Field, Heading, Input } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'
import { Icon } from '@/components/ui/icon'

export function ResetForm({ turnstileSiteKey, next }: { turnstileSiteKey: string; next?: string | null }) {
  const ready = useClientReady()
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | undefined>(undefined)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const emailRef = useRef<HTMLInputElement>(null)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError('Enter a valid email address.')
      setError(null)
      emailRef.current?.focus()
      return
    }

    setPending(true)
    setError(null)
    setEmailError(undefined)
    const res = await formRequest('/api/auth/password/reset/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, turnstileToken: captchaToken, next }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Something went wrong. Try again.')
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
      <div className="py-2 text-center">
        <div className="mx-auto mb-4 flex size-[3rem] items-center justify-center rounded-full border border-[var(--color-positive)]/30 bg-[var(--color-positive-wash)] text-[var(--color-positive)]">
          <Icon name="check" className="size-[1.5rem]" />
        </div>
        <Heading as="h1" size="title">
          Check your email.
        </Heading>
        <p className="mt-2 text-[length:var(--text-small)] leading-relaxed text-[var(--color-ink-soft)]">
          If there&rsquo;s an account for that address, the recovery link is on its way. Please check your inbox and spam folder.
        </p>
        <div className="mt-6 border-t border-[var(--color-line)] pt-4 text-center">
          <a href={loginHref} className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] hover:underline">
            <Icon name="arrow-left" className="size-[1rem]" /> Return to log in
          </a>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-5">
        <span className="mb-1.5 inline-block text-[length:var(--text-micro)] font-bold uppercase tracking-[0.2em] text-[var(--color-signal)]">
          Account Recovery
        </span>
        <Heading as="h1" size="page">
          Reset password.
        </Heading>
        <p className="mt-1.5 text-[length:var(--text-small)] leading-relaxed text-[var(--color-ink-soft)]">
          Enter your registered email address and we&rsquo;ll send you a secure link to reset your password.
        </p>
      </div>

      <form method="post" onSubmit={onSubmit} className="mt-4 flex min-w-0 flex-col gap-4" noValidate aria-busy={pending}>
        {/* Inert until hydrated and while sending: one disabled fieldset covers every control (tested in 47-workflow-handoffs). */}
        <fieldset disabled={!ready || pending} className="contents">
          <Field label="Institutional email" hint="Enter the email address linked to your KNEST account." error={emailError}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                ref={emailRef}
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                disabled={!ready}
                onChange={() => emailError && setEmailError(undefined)}
              />
            )}
          </Field>

          {error && (
            <p role="alert" className="rounded-[var(--radius-md)] border border-[var(--color-critical)]/30 bg-[var(--color-critical-wash)] px-4 py-3 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
              {error}
            </p>
          )}

          <TurnstileWidget siteKey={turnstileSiteKey} action="password-reset" onToken={setCaptchaToken} resetSignal={captchaReset} />

          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={pending}
            disabled={!ready || captchaPending}
            iconAfter="arrow-right"
            className="mt-2 text-sm font-semibold"
          >
            {pending ? 'Sending link…' : 'Send recovery link'}
          </Button>
        </fieldset>
      </form>

      <div className="mt-6 border-t border-[var(--color-line)] pt-4 text-center">
        <a href={loginHref} className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] hover:underline">
          <Icon name="arrow-left" className="size-[1rem]" /> Back to log in
        </a>
      </div>
    </div>
  )
}
