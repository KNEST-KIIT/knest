'use client'

import { formRequest } from '@/lib/form-request'
import { useClientReady } from '@/lib/use-client-ready'
import Link from 'next/link'

import { safeNext } from '@/lib/safe-next'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Alert, Field, Heading, Input } from '@/components/ui'
import { GoogleButton } from '@/components/auth/google-button'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'

export function SignupForm({ googleEnabled, turnstileSiteKey }: { googleEnabled: boolean; turnstileSiteKey: string }) {
  const router = useRouter()
  const ready = useClientReady()
  const searchParams = useSearchParams()
  const returnTo = safeNext(searchParams.get('next'))
  const [pending, setPending] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({})
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!pending) {
      if (fieldErrors.name) {
        nameRef.current?.focus()
      } else if (fieldErrors.email) {
        emailRef.current?.focus()
      }
    }
  }, [fieldErrors, pending])

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const email = String(form.get('email') ?? '').trim()
    const nextErrors: { name?: string; email?: string } = {}
    if (!name) nextErrors.name = 'Tell us your name.'
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = 'Enter a valid email address.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setError(null)
      return
    }

    setPending(true)
    setError(null)
    setFieldErrors({})

    const res = await formRequest('/api/auth/password/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        turnstileToken: captchaToken,
        next: returnTo,
      }),
    })
    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      setPending(false)
      setCaptchaToken(null)
      setCaptchaReset((n) => n + 1)
      const err = data.error ?? 'Something went wrong. Try again.'
      if (err.toLowerCase().includes('email') || err.toLowerCase().includes('address')) {
        setFieldErrors({ email: err })
        setError(null)
      } else if (err.toLowerCase().includes('name')) {
        setFieldErrors({ name: err })
        setError(null)
      } else {
        setError(err)
        setFieldErrors({})
      }
      return
    }

    // The same screen for a new and an existing address (KN-22b). The link in
    // the mailbox signs the person in and carries them on to onboarding.
    router.push(`/verify?sent=1&email=${encodeURIComponent(email)}${returnTo ? `&next=${encodeURIComponent(returnTo)}` : ''}`)
  }

  return (
    <div>
      <div className="mb-3">
        <Heading as="h1" size="page">
          Start your journey.
        </Heading>
        <p className="mt-1 text-sm leading-snug text-[var(--color-ink-soft)] [@media(max-height:760px)]:hidden">
          One account. It follows you from first prototype to venture.
        </p>
      </div>

      {/* Only when the provider is configured: otherwise this leads to an Auth.js error page (KN-15). */}
      {googleEnabled && (
        <>
          <GoogleButton label="Sign up with Google" next={returnTo} />

          <div className="my-3 flex items-center gap-3 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
            <span className="h-px flex-1 bg-[var(--color-line)]" />
            or continue with email
            <span className="h-px flex-1 bg-[var(--color-line)]" />
          </div>
        </>
      )}

      <form method="post" onSubmit={onSubmit} className="mt-3 flex min-w-0 flex-col gap-3" noValidate aria-busy={pending}>
        {/* Inert until hydrated and while sending: one disabled fieldset covers every control (tested in 47-workflow-handoffs). */}
        <fieldset disabled={!ready || pending} className="contents">
          <Field label="Full name" error={fieldErrors.name}>
            {(fieldProps) => (
              <Input
                {...fieldProps}
                ref={nameRef}
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Aarav Sharma"
                required
                disabled={!ready}
                onChange={() => {
                  if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
                }}
              />
            )}
          </Field>

          <Field label="Email address" error={fieldErrors.email}>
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
                onChange={() => {
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
                }}
              />
            )}
          </Field>

          {error && <Alert tone="error">{error}</Alert>}

          <TurnstileWidget siteKey={turnstileSiteKey} action="signup" onToken={setCaptchaToken} resetSignal={captchaReset} />

          <p className="text-[length:var(--text-micro)] leading-snug text-[var(--color-ink-soft)]">
            We email you a link to set your password. By continuing you accept our{' '}
            <Link href="/privacy" className="font-medium text-[var(--color-signal)] underline underline-offset-4">
              privacy policy
            </Link>{' '}
            and{' '}
            <Link href="/terms" className="font-medium text-[var(--color-signal)] underline underline-offset-4">
              Terms and Conditions
            </Link>
            .
          </p>

          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={pending}
            disabled={!ready || captchaPending}
            className="text-sm font-semibold"
          >
            {pending ? 'Sending activation link…' : 'Continue with email'}
          </Button>
        </fieldset>
      </form>

      <p className="mt-4 text-center text-sm text-[var(--color-ink-soft)]">
        Already have an account?{' '}
        <a
          href={returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : '/login'}
          className="inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--color-signal)] underline-offset-4 hover:underline"
        >
          Log in
        </a>
      </p>
    </div>
  )
}
