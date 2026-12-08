'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

type Template = 'info' | 'releasing_soon' | 'contact'
export type VentureFormValues = {
  id?: string
  name: string
  slug: string
  tagline: string
  story: string
  stage: 'idea' | 'building' | 'launched'
  template: Template
  websiteUrl: string
  contactEmail: string
  launchOn: string
  /** True once the page has been public: its address is then fixed. */
  addressLocked: boolean
}

const TEMPLATES: { value: Template; name: string; summary: string }[] = [
  { value: 'info', name: 'About', summary: 'A simple page about what you are making and why.' },
  { value: 'releasing_soon', name: 'Releasing soon', summary: 'A teaser with your launch date, for something not ready yet.' },
  { value: 'contact', name: 'Contact us', summary: 'A page with a public email address, for people to reach you.' },
]

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)

/** Create or edit a venture. The page style decides which extra field appears, so a student is never asked for something the page will not use. */
export function VentureForm({ initial }: { initial: VentureFormValues }) {
  const router = useRouter()
  const editing = Boolean(initial.id)
  const [v, setV] = useState(initial)
  const [slugTouched, setSlugTouched] = useState(editing)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'slug' | 'websiteUrl' | 'contactEmail', string>>>({})
  const set = <K extends keyof VentureFormValues>(key: K, value: VentureFormValues[K]) => {
    setSaved(false)
    setV((current) => ({ ...current, [key]: value }))
  }

  // The same rules the server applies, checked first so each problem is shown beside its own field.
  function check() {
    const found: typeof fieldErrors = {}
    if (v.name.trim().length < 2) found.name = 'Give the venture a name of at least 2 characters.'
    if (!v.addressLocked && (v.slug.length < 3 || v.slug.length > 50 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug))) found.slug = 'Use 3 to 50 lowercase letters or numbers, with single hyphens between words.'
    if (v.websiteUrl.trim() && !/^https?:\/\/\S+\.\S+/.test(v.websiteUrl.trim())) found.websiteUrl = 'Enter the full address, starting with https://.'
    if (v.template === 'contact' && v.contactEmail && !/^\S+@\S+\.\S+$/.test(v.contactEmail)) found.contactEmail = 'Enter the email address people should write to.'
    return found
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const found = check()
    setFieldErrors(found)
    if (Object.keys(found).length > 0) {
      setError('Fix the marked fields, then save again.')
      return
    }
    setBusy(true)
    setError(null)
    setSaved(false)
    const payload = { name: v.name, slug: v.slug, tagline: v.tagline, story: v.story, stage: v.stage, template: v.template, websiteUrl: v.websiteUrl || null, contactEmail: v.template === 'contact' ? v.contactEmail || null : null, launchOn: v.template === 'releasing_soon' ? v.launchOn || null : null }
    const res = await formRequest(editing ? `/api/ventures/${initial.id}` : '/api/ventures', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing ? { action: 'update', venture: payload } : payload),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    if (editing) {
      setSaved(true)
      router.refresh()
    } else {
      router.push(`/dashboard/ventures/${data.id}`)
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} aria-busy={busy} className="flex max-w-[44rem] flex-col gap-5" noValidate>
      <Field label="Name" error={fieldErrors.name}>
        {(props) => (
          <Input
            {...props}
            required
            maxLength={80}
            value={v.name}
            onChange={(event) => {
              set('name', event.target.value)
              if (!slugTouched) set('slug', slugify(event.target.value))
            }}
          />
        )}
      </Field>
      <Field label="One-line pitch" optional hint="What it is, in one sentence. Up to 140 characters.">
        {(props) => <Input {...props} maxLength={140} value={v.tagline} onChange={(event) => set('tagline', event.target.value)} />}
      </Field>
      <Field label="Stage">
        {(props) => (
          <Select {...props} value={v.stage} onChange={(event) => set('stage', event.target.value as VentureFormValues['stage'])}>
            <option value="idea">Idea</option>
            <option value="building">Building</option>
            <option value="launched">Launched</option>
          </Select>
        )}
      </Field>

      <fieldset>
        <legend className="text-[length:var(--text-small)] font-medium">Page style</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {TEMPLATES.map((t) => (
            <label key={t.value} className={`flex cursor-pointer flex-col gap-1 rounded-[var(--radius-md)] border p-3 text-[length:var(--text-small)] ${v.template === t.value ? 'border-[var(--color-signal)] bg-[var(--color-signal-wash)]' : 'border-[var(--color-line)] hover:bg-[var(--color-paper-soft)]'}`}>
              <span className="flex items-center gap-2 font-semibold">
                <input type="radio" name="template" className="size-[1.125rem] accent-[var(--color-signal)]" checked={v.template === t.value} onChange={() => set('template', t.value)} />
                {t.name}
              </span>
              <span className="text-[var(--color-ink-soft)]">{t.summary}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {v.template === 'releasing_soon' && (
        <Field label="Launch date" hint="Shown on the page as the day you are releasing.">
          {(props) => <Input {...props} type="date" value={v.launchOn} onChange={(event) => set('launchOn', event.target.value)} />}
        </Field>
      )}
      {v.template === 'contact' && (
        <Field label="Public contact email" hint="Anyone who opens the page will see this address." error={fieldErrors.contactEmail}>
          {(props) => <Input {...props} type="email" value={v.contactEmail} onChange={(event) => set('contactEmail', event.target.value)} />}
        </Field>
      )}

      <Field label="Description" optional hint="Plain text. Up to 4,000 characters. Line breaks are kept.">
        {(props) => <Textarea {...props} rows={8} maxLength={4000} value={v.story} onChange={(event) => set('story', event.target.value)} />}
      </Field>
      <Field label="Website" optional hint="If you already have one. It must start with https://." error={fieldErrors.websiteUrl}>
        {(props) => <Input {...props} type="url" maxLength={300} value={v.websiteUrl} onChange={(event) => set('websiteUrl', event.target.value)} />}
      </Field>
      <Field label="Page address" hint={v.addressLocked ? 'Fixed, because the page has been public.' : `kiitnest.com/v/${v.slug || 'your-address'}`} error={fieldErrors.slug}>
        {(props) => (
          <Input
            {...props}
            required
            maxLength={50}
            disabled={v.addressLocked}
            value={v.slug}
            onChange={(event) => {
              setSlugTouched(true)
              set('slug', event.target.value.toLowerCase())
            }}
          />
        )}
      </Field>

      {error && <Alert tone="error">{error}</Alert>}
      {saved && (
        <p role="status" className="text-[length:var(--text-small)] font-medium">
          Saved.
        </p>
      )}
      <div>
        <Button type="submit" loading={busy}>
          {editing ? 'Save changes' : 'Create venture'}
        </Button>
      </div>
    </form>
  )
}
