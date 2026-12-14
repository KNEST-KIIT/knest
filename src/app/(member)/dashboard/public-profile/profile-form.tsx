'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

/** Edit and publish the public profile. It is opt-in: nothing is visible until the box is ticked and saved. */
export function PublicProfileForm({ initial }: { initial: { handle: string; headline: string; about: string; githubUrl: string; isPublished: boolean } }) {
  const router = useRouter()
  const [v, setV] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => {
    setSaved(false)
    setV((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await formRequest('/api/profile/public', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...v, githubUrl: v.githubUrl || null }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    setSaved(true)
    router.refresh()
  }

  return (
    <form onSubmit={submit} aria-busy={busy} className="flex max-w-[44rem] flex-col gap-5" noValidate>
      <Field label="Handle" hint={`Your page will be kiitnest.com/u/${v.handle || 'your-handle'}. Letters, numbers, hyphens and underscores.`}>
        {(props) => <Input {...props} required maxLength={30} value={v.handle} onChange={(event) => set('handle', event.target.value.toLowerCase())} autoComplete="off" />}
      </Field>
      <Field label="Headline" optional hint="One line about you, for example: Full-stack developer and hardware tinkerer.">
        {(props) => <Input {...props} maxLength={120} value={v.headline} onChange={(event) => set('headline', event.target.value)} />}
      </Field>
      <Field label="About you" optional hint="Plain text. Up to 2,000 characters.">
        {(props) => <Textarea {...props} rows={6} maxLength={2000} value={v.about} onChange={(event) => set('about', event.target.value)} />}
      </Field>
      <Field label="GitHub" optional hint="Your profile address, starting with https://.">
        {(props) => <Input {...props} type="url" maxLength={300} value={v.githubUrl} onChange={(event) => set('githubUrl', event.target.value)} />}
      </Field>
      <label className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)] font-medium">
        <input type="checkbox" className="size-[1.5rem] accent-[var(--color-signal)]" checked={v.isPublished} onChange={(event) => set('isPublished', event.target.checked)} />
        Make my profile public
      </label>
      <p className="-mt-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
        Anyone on the internet can open a public profile, and search engines can list it. Your name, school, graduation year and the links above are shown. You can switch it off at any time.
      </p>
      {error && <Alert tone="error">{error}</Alert>}
      {saved && (
        <p role="status" className="text-[length:var(--text-small)] font-medium">
          Saved.{v.isPublished && (
            <>
              {' '}
              <a href={`/u/${v.handle}`} target="_blank" rel="noreferrer" className="text-[var(--color-signal)] underline underline-offset-4">
                View your page<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </>
          )}
        </p>
      )}
      <div>
        <Button type="submit" loading={busy}>
          Save profile
        </Button>
      </div>
    </form>
  )
}
