'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import { formRequest } from '@/lib/form-request'

type RoleOption = { role: string; label: string; summary: string }

/**
 * Invite a person to a staff role: an address, a role and an optional note. The invitation is mailed, and
 * the link is also shown here once, so it can be passed on by hand if the mail is slow or filtered.
 */
export function InviteForm({ roles }: { roles: RoleOption[] }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<{ email: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const chosen = roles.find((r) => r.role === role)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setLink(null)
    const res = await formRequest('/api/admin/invites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, staffRole: role, note }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setError(data?.error ?? 'That did not send.')
      return
    }
    setLink({ email, url: data.link })
    setEmail('')
    setNote('')
    setCopied(false)
    router.refresh()
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Email address" hint="They must sign in or sign up with exactly this address.">
        {(props) => <Input {...props} type="email" autoComplete="off" required value={email} onChange={(event) => setEmail(event.target.value)} />}
      </Field>
      <Field label="Role">
        {(props) => (
          <Select {...props} required value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">Choose a role</option>
            {roles.map((r) => (
              <option key={r.role} value={r.role}>
                {r.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {chosen && <p className="-mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{chosen.summary}</p>}
      <Field label="Note" optional hint="Shown to them on the invitation. Up to 200 characters.">
        {(props) => <Textarea {...props} rows={2} maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />}
      </Field>
      {error && (
        <Alert tone="error">{error}</Alert>
      )}
      <div>
        <Button type="submit" loading={busy} disabled={!email.trim() || !role}>
          Send invitation
        </Button>
      </div>

      {link && (
        <div role="status" className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-3 text-[length:var(--text-small)]">
          <p className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
            <Icon name="circle-check" className="size-[1.125rem] text-[var(--color-positive)]" /> Invitation sent to {link.email}
          </p>
          <p className="mt-1 text-[var(--color-ink-soft)]">If the email does not arrive, send them this link yourself. It works once, for 7 days, and only for that address.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-[var(--radius-sm)] bg-[var(--color-paper-raised)] px-2 py-1 text-[length:var(--text-micro)]">{link.url}</code>
            <Button type="button" size="sm" variant="secondary" onClick={copy}>
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>
      )}
    </form>
  )
}
