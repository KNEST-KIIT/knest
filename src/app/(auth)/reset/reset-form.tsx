'use client'

import { formRequest } from '@/lib/form-request'
import { useClientReady } from '@/lib/use-client-ready'

import { useState } from 'react'
import { Field, Input } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'
import { Icon } from '@/components/ui/icon'

export function ResetForm({ turnstileSiteKey, next }: { turnstileSiteKey: string; next?: string | null }) {
  const ready = useClientReady()
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login'
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const form = new FormData(event.currentTarget)
    const res = await formRequest('/api/auth/password/reset/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.get('email'), turnstileToken: captchaToken, next }),
    })
    // The endpoint answers the same whether or not the account exists, but a failed human
    // check is a different thing and must be shown, or the person waits for mail that was never sent.
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'Something went wrong. Try again.')
      setPending(false)
      setCaptchaToken(null)
      setCaptchaReset((n) => n + 1)
      return
    }
    // Identical response whether or not the account exists (CONTENT_SPEC.md §3)
    // — this endpoint always reports success.
    setSent(true)
    setPending(false)
  }

  if (sent) {
    return (
      <div className="text-center py-2">
        <div className="mx-auto size-12 rounded-full bg-[var(--color-positive-wash)] text-[var(--color-positive)] flex items-center justify-center mb-4 border border-[var(--color-positive)]/30">
          <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-[var(--color-ink)]">
          Check your email.
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ink-soft)] leading-relaxed">
          If there&rsquo;s an account for that address, the recovery link is on its way. Please check your inbox and spam folder.
        </p>
        <div className="mt-8 pt-6 border-t border-[var(--color-line)]/60 text-center">
          <a href={loginHref} className="text-sm font-semibold text-[var(--color-signal)] hover:underline">
            <Icon name="arrow-left" className="inline size-4 align-[-0.2em]" /> Return to log in
          </a>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6">
        <span className="inline-block text-[length:var(--text-micro)] font-bold uppercase tracking-[0.2em] text-[var(--color-signal)] mb-1.5">
          Account Recovery
        </span>
        <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-ink)]">
          Reset password.
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-ink-soft)] leading-relaxed">
          Enter your registered institutional email and we&rsquo;ll send you a secure link to reset your credentials.
        </p>
      </div>

      <form method="post" onSubmit={onSubmit} className="mt-5" noValidate aria-busy={pending}>
        <fieldset disabled={!ready || pending} className="flex min-w-0 flex-col gap-5">
        <Field label="Institutional email">
          {(fieldProps) => (
            <Input 
              {...fieldProps} 
              name="email" 
              type="email" 
              autoComplete="email" 
              placeholder="you@example.com" 
              required 
            />
          )}
        </Field>
        
        {error && (
          <p role="alert" className="text-sm text-[var(--color-critical)]">
            {error}
          </p>
        )}

        <TurnstileWidget siteKey={turnstileSiteKey} action="password-reset" onToken={setCaptchaToken} resetSignal={captchaReset} />

        <Button 
          type="submit" 
          size="lg" 
          fullWidth 
          disabled={!ready || pending || captchaPending}
          aria-busy={pending}
          className={`${pending ? 'disabled:opacity-100 disabled:cursor-progress ' : ''}mt-2 text-sm font-semibold tracking-wide uppercase`}
        >
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Sending Link…
            </span>
          ) : (
            <>Send recovery link <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" /></>
          )}
        </Button>
        </fieldset>
      </form>

      <div className="mt-8 pt-6 border-t border-[var(--color-line)]/60 text-center">
        <a href={loginHref} className="text-sm font-semibold text-[var(--color-signal)] hover:underline transition-all">
          <Icon name="arrow-left" className="inline size-4 align-[-0.2em]" /> Back to log in
        </a>
      </div>
    </div>
  )
}
