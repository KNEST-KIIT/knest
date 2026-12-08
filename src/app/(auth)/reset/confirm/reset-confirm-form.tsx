'use client'

import { formRequest } from '@/lib/form-request'
import { useClientReady } from '@/lib/use-client-ready'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Field, Heading, PasswordInput } from '@/components/ui'
import { Button } from '@/components/ui/button'

export function ResetConfirmForm({ email, token, next }: { email: string; token: string; next?: string | null }) {
  const ready = useClientReady()
  const resetHref = next ? `/reset?next=${encodeURIComponent(next)}` : '/reset'
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    if (password.length < 12) {
      setPasswordError('Choose a password of at least 12 characters.')
      setError(null)
      passwordRef.current?.focus()
      return
    }

    setPending(true)
    setError(null)
    setPasswordError(undefined)

    const res = await formRequest('/api/auth/password/reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, token, password }),
    })
    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      setError(data.error ?? 'That link has expired. Request a new one.')
      setPending(false)
      passwordRef.current?.focus()
      return
    }

    router.push(`/login?reset=success${next ? `&next=${encodeURIComponent(next)}` : ''}`)
  }

  return (
    <div>
      <Heading as="h1" size="page">
        Set a new password.
      </Heading>

      <form method="post" onSubmit={onSubmit} className="mt-6 flex min-w-0 flex-col gap-5" noValidate aria-busy={pending}>
        {/* Inert until hydrated and while sending: one disabled fieldset covers every control (tested in 47-workflow-handoffs). */}
        <fieldset disabled={!ready || pending} className="contents">
          <Field label="New password" hint="At least 12 characters." error={passwordError}>
            {(fieldProps) => (
              <PasswordInput
                {...fieldProps}
                ref={passwordRef}
                name="password"
                autoComplete="new-password"
                minLength={12}
                required
                disabled={!ready}
                onChange={() => passwordError && setPasswordError(undefined)}
              />
            )}
          </Field>

          {error && (
            <Alert tone="error">
              {error}{' '}
              <a href={resetHref} className="font-medium text-[var(--color-signal)] underline underline-offset-4">
                Request a new link.
              </a>
            </Alert>
          )}

          <Button type="submit" size="lg" fullWidth loading={pending} disabled={!ready}>
            {pending ? 'Saving…' : 'Save new password'}
          </Button>
        </fieldset>
      </form>
    </div>
  )
}
