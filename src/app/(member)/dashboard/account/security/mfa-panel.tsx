'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Heading, Input } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

type Props = {
  /** 'verify' = enrolled, this session still owes a code. 'enrol' = no factor yet. 'done' = enrolled and verified. */
  mode: 'verify' | 'enrol' | 'done'
  /** Staff access is refused until a factor exists (STAFF_MFA_REQUIRED). */
  enrolRequired: boolean
  recoveryRemaining: number
  canReset: boolean
  next: string | null
}

async function post(url: string, body?: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await formRequest(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, data }
}

export function MfaPanel({ mode, enrolRequired, recoveryRemaining, canReset, next }: Props) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const codeRef = useRef<HTMLInputElement>(null)

  function finish() {
    router.push(next ?? '/admin/overview')
    router.refresh()
  }

  async function start() {
    if (pending) return
    setPending(true)
    setError(null)
    const r = await post('/api/auth/mfa/enrol')
    setPending(false)
    if (!r.ok) return setError(String(r.data.error ?? 'We couldn’t start setup. Try again.'))
    setSetup({ secret: String(r.data.secret), uri: String(r.data.uri) })
  }

  async function submitCode(event: React.FormEvent<HTMLFormElement>, url: string) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
    const r = await post(url, { code })
    setPending(false)
    if (!r.ok) {
      setError(String(r.data.error ?? 'That code is not right.'))
      codeRef.current?.focus()
      return
    }
    if (Array.isArray(r.data.recoveryCodes)) setCodes(r.data.recoveryCodes as string[])
    else finish()
  }

  async function reset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setResetError(null)
    setNotice(null)
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') ?? '')
    const r = await post('/api/auth/mfa/reset', { email })
    setPending(false)
    if (!r.ok) return setResetError(String(r.data.error ?? 'We couldn’t reset that account.'))
    form.reset()
    setNotice('Two-step verification was cleared and that person was signed out. They set it up again at their next sign-in.')
  }

  if (codes) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="success" title="Two-step verification is on.">
          Save these recovery codes now. Each works once if you lose your phone, and they are not shown again.
        </Alert>
        <ul className="grid grid-cols-2 gap-2 font-[family-name:var(--font-mono)] text-[length:var(--text-small)] sm:grid-cols-5" aria-label="Recovery codes">
          {codes.map((c) => (
            <li key={c} className="rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 py-2">
              {c}
            </li>
          ))}
        </ul>
        <div>
          <Button onClick={finish}>I have saved my codes</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      {mode === 'verify' && (
        <form onSubmit={(e) => submitCode(e, '/api/auth/mfa/verify')} aria-busy={pending} className="flex max-w-md flex-col gap-3" noValidate>
          <Heading as="h2" size="heading">Enter your code</Heading>
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            This sign-in needs your second step before the staff console opens. Use the six-digit code from your authenticator app, or a recovery code.
          </p>
          <Field label="Code">
            {(f) => <Input {...f} ref={codeRef} name="code" autoComplete="one-time-code" autoFocus required maxLength={32} />}
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <div>
            <Button type="submit" loading={pending}>Verify</Button>
          </div>
        </form>
      )}

      {mode === 'enrol' && !setup && (
        <div className="flex max-w-xl flex-col gap-3">
          <Heading as="h2" size="heading">Set up two-step verification</Heading>
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            Staff accounts can read applicants&rsquo; documents and change roles, so a password alone is not enough. You will need an authenticator app
            such as Google Authenticator, Microsoft Authenticator or 1Password.
          </p>
          {enrolRequired && (
            <Alert tone="warning">Staff access stays closed for your account until this is set up.</Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <div>
            <Button onClick={start} loading={pending}>Start setup</Button>
          </div>
        </div>
      )}

      {mode === 'enrol' && setup && (
        <form onSubmit={(e) => submitCode(e, '/api/auth/mfa/confirm')} aria-busy={pending} className="flex max-w-xl flex-col gap-4" noValidate>
          <Heading as="h2" size="heading">Add KNEST to your authenticator app</Heading>
          <ol className="list-decimal space-y-2 pl-5 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            <li>
              In the app, choose to add an account, then enter this key by hand (or <a className="font-medium text-[var(--color-signal)] underline underline-offset-4" href={setup.uri}>open it in your authenticator</a> if this phone has one).
            </li>
            <li>Enter the six-digit code the app shows.</li>
          </ol>
          <p className="break-all rounded-[var(--radius-sm)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] px-3 py-2 font-[family-name:var(--font-mono)] text-[length:var(--text-small)] tracking-wider" aria-label="Setup key">
            {setup.secret.match(/.{1,4}/g)?.join(' ')}
          </p>
          <Field label="Six-digit code">
            {(f) => <Input {...f} ref={codeRef} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" required maxLength={7} />}
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <div>
            <Button type="submit" loading={pending}>Turn on two-step verification</Button>
          </div>
        </form>
      )}

      {mode === 'done' && (
        <div className="flex max-w-xl flex-col gap-2">
          <Heading as="h2" size="heading">Two-step verification is on</Heading>
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            Your sign-in asks for a code from your authenticator app. You have {recoveryRemaining} unused recovery {recoveryRemaining === 1 ? 'code' : 'codes'}.
            If you lose your phone and your codes, a super admin can reset this for you.
          </p>
        </div>
      )}

      {canReset && (
        <form onSubmit={reset} aria-busy={pending} className="flex max-w-md flex-col gap-3 border-t border-[var(--color-line)] pt-6" noValidate>
          <Heading as="h2" size="heading">Reset someone else&rsquo;s two-step verification</Heading>
          <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            For a staff member who lost their phone and recovery codes. They are signed out, and the reset is recorded in the audit trail.
          </p>
          <Field label="Their email address">{(f) => <Input {...f} name="email" type="email" autoComplete="off" required />}</Field>
          {notice && <Alert tone="success">{notice}</Alert>}
          {resetError && <Alert tone="error">{resetError}</Alert>}
          <div>
            <Button type="submit" variant="danger" loading={pending}>Reset two-step verification</Button>
          </div>
        </form>
      )}
    </div>
  )
}
