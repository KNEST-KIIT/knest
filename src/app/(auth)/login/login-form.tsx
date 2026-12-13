'use client'

import { formRequest } from '@/lib/form-request'

import { safeNext } from '@/lib/safe-next'
import { useRef, useState, useSyncExternalStore } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Alert, Field, Heading, Input, PasswordInput } from '@/components/ui'
import { GoogleButton } from '@/components/auth/google-button'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'

const subscribe = () => () => {}
const clientReady = () => true
const serverReady = () => false

export function LoginForm({ googleEnabled, turnstileSiteKey, recoveryNext = null }: { googleEnabled: boolean; turnstileSiteKey: string; recoveryNext?: string | null }) {
  // Do not let a slow-loading page submit credentials before React owns the form.
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady)
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, setPending] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  // Staff with a second factor answer a challenge after the password step (S-03).
  const [challenge, setChallenge] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const codeRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken
  // Auth.js sends a failed Google sign-in back here as ?error=<code>. Say what happened and what to do.
  const providerError = searchParams.get('error')
  const [error, setError] = useState<string | null>(
    providerError === 'AccessDenied'
      ? 'This account can’t sign in. Contact the KNEST team if you think that is a mistake.'
      : providerError === 'OAuthAccountNotLinked'
        ? 'You already have a KNEST account with this email. Log in with your password, then open Account to connect Google.'
      : providerError === 'GoogleSessionExpired'
        ? 'Your Google sign-in expired or this browser lost its sign-in check. Select Continue with Google to start again in this tab.'
      : providerError === 'GoogleUnavailable'
        ? 'Google sign-in isn’t available right now. Log in with your email and password.'
        : providerError === 'TooManyAttempts'
        ? 'Too many attempts. Wait a few minutes and try again.'
        : providerError
        ? 'Google sign-in didn’t finish. Try again, or log in with your email and password.'
        : null,
  )
  const emailRef = useRef<HTMLInputElement>(null)
  const next = safeNext(searchParams.get('next')) ?? recoveryNext

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // The button stays enabled while signing in (loading is not disabled), so Enter could submit twice.
    if (pending) return

    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const nextFieldErrors: { email?: string; password?: string } = {}
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextFieldErrors.email = 'Enter a valid email address.'
    if (!password) nextFieldErrors.password = 'Enter your password.'

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      setError(null)
      if (nextFieldErrors.email) emailRef.current?.focus()
      else if (nextFieldErrors.password) passwordRef.current?.focus()
      return
    }

    setPending(true)
    setError(null)
    setFieldErrors({})

    const res = await formRequest('/api/auth/password/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, turnstileToken: captchaToken }),
    })
    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      setError(data.error ?? 'Something went wrong. Try again.')
      setPending(false)
      // "Busy" was answered before the human check ran, so its token is unspent and still good for the retry.
      if (res.status !== 503) {
        setCaptchaToken(null)
        setCaptchaReset((n) => n + 1)
      }
      emailRef.current?.focus()
      return
    }

    if (data.mfaRequired && typeof data.challenge === 'string') {
      setChallenge(data.challenge)
      setPending(false)
      return
    }

    router.push(next ?? '/auth/complete')
    router.refresh()
  }

  async function onCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !challenge) return
    setPending(true)
    setError(null)
    const form = new FormData(event.currentTarget)
    const res = await formRequest('/api/auth/password/login/mfa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challenge, code: form.get('code') }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error ?? 'Something went wrong. Try again.')
      setPending(false)
      codeRef.current?.focus()
      return
    }
    router.push(next ?? '/auth/complete')
    router.refresh()
  }

  if (challenge) {
    return (
      <div>
        <Heading as="h1" size="page">
          Enter your code.
        </Heading>
        <p className="mt-1 text-sm leading-snug text-[var(--color-ink-soft)]">
          Open your authenticator app and enter the six-digit code for KNEST. Lost your phone? Use one of your recovery codes instead.
        </p>
        <form onSubmit={onCode} className="mt-4 flex flex-col gap-3" noValidate>
          <Field label="Code">
            {(fieldProps) => (
              <Input {...fieldProps} ref={codeRef} name="code" inputMode="text" autoComplete="one-time-code" autoFocus required maxLength={32} />
            )}
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" fullWidth loading={pending} className="text-sm font-semibold">
            {pending ? 'Checking…' : 'Verify and sign in'}
          </Button>
          <Button type="button" variant="link" onClick={() => { setChallenge(null); setError(null) }}>
            Start again
          </Button>
        </form>
      </div>
    )
  }

  return (
    <div>
      {searchParams.get('reset') === 'success' && <p role="status" className="mb-6 text-sm text-[var(--color-positive)]">Your password is updated. Log in to continue.</p>}
      <div className="mb-3">
        <Heading as="h1" size="page">
          Welcome back.
        </Heading>
        <p className="mt-1 text-sm leading-snug text-[var(--color-ink-soft)] [@media(max-height:700px)]:hidden">
          Sign in to access your venture dashboard and resources.
        </p>
      </div>

      {/* Only when the provider is configured: otherwise this leads to an Auth.js error page (KN-15). */}
      {googleEnabled && (
        <>
        <GoogleButton label="Continue with Google" next={next} />
      
        <div className="my-3 flex items-center gap-3 text-xs text-[var(--color-ink-muted)]">
          <span className="h-px flex-1 bg-[var(--color-line)]" />
          or continue with email
          <span className="h-px flex-1 bg-[var(--color-line)]" />
        </div>
        </>
      )}

      <form method="post" action="/api/auth/password/login" onSubmit={onSubmit} className="mt-3 flex flex-col gap-3" noValidate>
        <fieldset disabled={!ready} className="contents">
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
              onChange={() => fieldErrors.email && setFieldErrors((p) => ({ ...p, email: undefined }))}
            />
          )}
        </Field>

        <div>
          <Field
            label="Password"
            error={fieldErrors.password}
            labelAction={
              <a
                href={next ? `/reset?next=${encodeURIComponent(next)}` : '/reset'}
                className="inline-flex min-h-[2.75rem] items-center text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4"
              >
                Forgot password?
              </a>
            }
          >
            {(fieldProps) => (
              <PasswordInput 
                {...fieldProps} 
                ref={passwordRef}
                name="password" 
                autoComplete="current-password" 
                required 
                disabled={!ready}
                onChange={() => fieldErrors.password && setFieldErrors((p) => ({ ...p, password: undefined }))}
              />
            )}
          </Field>
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        <TurnstileWidget siteKey={turnstileSiteKey} action="login" onToken={setCaptchaToken} resetSignal={captchaReset} />

        <Button 
          type="submit" 
          size="lg" 
          fullWidth 
          loading={pending}
          disabled={!ready || captchaPending}
          className="text-sm font-semibold"
        >
          {pending ? 'Signing in…' : ready ? 'Log in' : 'Loading sign-in…'}
        </Button>
        {captchaPending && !pending && (
          <p role="status" className="text-center text-sm text-[var(--color-ink-muted)]">Checking you are human…</p>
        )}
        </fieldset>
      </form>

      <p className="mt-4 text-center text-sm text-[var(--color-ink-soft)]">
        New to KNEST?{' '}
        <a href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="inline-flex min-h-[2.75rem] items-center font-semibold text-[var(--color-signal)] underline-offset-4 hover:underline">
          Create an account
        </a>
      </p>
    </div>
  )
}
