'use client'

import { useState } from 'react'
import { Field, Input } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { TurnstileWidget } from '@/components/security/turnstile-widget'
import { formRequest } from '@/lib/form-request'

/**
 * "Notify me when it opens": a real capture for a program that cannot be applied to yet. A signed-in member presses
 * one button (their name and address are used); a visitor gives a name and an address. Once recorded, the control
 * says so and names the address, so there is never a dead end.
 */
export function NotifyMe({
  slug,
  signedInEmail,
  alreadyAsked,
  turnstileSiteKey,
  label,
}: {
  slug: string
  signedInEmail: string | null
  alreadyAsked: boolean
  turnstileSiteKey: string
  label: string
}) {
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState<string | null>(alreadyAsked ? signedInEmail : null)
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const captchaPending = Boolean(turnstileSiteKey) && !captchaToken

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const form = new FormData(event.currentTarget)
      const res = await formRequest(`/api/programs/${encodeURIComponent(slug)}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: form.get('name'), email: form.get('email'), turnstileToken: captchaToken }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'That did not save. Try again.')
        setCaptchaToken(null)
        setCaptchaReset((n) => n + 1)
        return
      }
      setDone((form.get('email') as string | null) || signedInEmail || 'your address')
    } catch {
      setError('Could not save your request right now. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  if (done) {
    return (
      <p role="status" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-4 text-[length:var(--text-small)]">
        Thanks. We have recorded {done} as interested in this program. The team keeps this list and uses it when applications open, so you do not need to do anything else.
      </p>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={pending} className="flex flex-col gap-4">
      {!signedInEmail && (
        <>
          <Field label="Your name">{(props) => <Input {...props} name="name" autoComplete="name" required minLength={2} maxLength={100} />}</Field>
          <Field label="Email address">{(props) => <Input {...props} name="email" type="email" autoComplete="email" required maxLength={254} />}</Field>
        </>
      )}
      {signedInEmail && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">We will write to {signedInEmail}.</p>}
      {error && (
        <p role="alert" className="text-sm font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
      <TurnstileWidget siteKey={turnstileSiteKey} action="contact" onToken={setCaptchaToken} resetSignal={captchaReset} />
      <Button type="submit" variant="secondary" size="lg" fullWidth loading={pending} disabled={captchaPending && !pending}>
        {label}
      </Button>
    </form>
  )
}
