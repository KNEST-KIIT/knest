'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui'
import { formRequest } from '@/lib/form-request'

type Track = { id: string; name: string; description: string; prize?: string }
type Criterion = { id: string; name: string; weight: number; description: string }

export type HackathonFormValues = {
  id?: string
  slug: string
  title: string
  tagline: string
  description: string
  status: string
  minTeamSize: number
  maxTeamSize: number
  allowSolo: boolean
  registrationsOpenAt: string | null
  registrationsCloseAt: string | null
  submissionsOpenAt: string | null
  submissionsCloseAt: string | null
  prizePoolSummary: string
  tracks: Track[]
  judgingCriteria: Criterion[]
  galleryPublic: boolean
  communityVotingEnabled: boolean
}

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft (not visible yet)' },
  { value: 'open', label: 'Open for registration' },
  { value: 'building', label: 'Building (teams are working)' },
  { value: 'judging', label: 'Judging' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
]

/** A stored instant as the value a datetime-local box wants, in the browser's own time zone (India for the team). */
const toInput = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromInput = (value: string) => (value ? new Date(value).toISOString() : null)
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

/**
 * Create or edit a hackathon: the basics, the schedule, the sponsor tracks and the judging rubric. The rubric's
 * running total is shown as you type, because the server will only accept weights that add up to exactly 100.
 */
export function HackathonForm({ initial }: { initial: HackathonFormValues }) {
  const router = useRouter()
  const editing = Boolean(initial.id)
  const [v, setV] = useState({
    ...initial,
    registrationsOpenAt: toInput(initial.registrationsOpenAt),
    registrationsCloseAt: toInput(initial.registrationsCloseAt),
    submissionsOpenAt: toInput(initial.submissionsOpenAt),
    submissionsCloseAt: toInput(initial.submissionsCloseAt),
  })
  const [slugTouched, setSlugTouched] = useState(editing)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => setV((current) => ({ ...current, [key]: value }))
  const total = v.judgingCriteria.reduce((sum, c) => sum + (Number.isFinite(c.weight) ? c.weight : 0), 0)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const res = await formRequest(editing ? `/api/admin/hackathons/${initial.id}` : '/api/admin/hackathons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...v,
        registrationsOpenAt: fromInput(v.registrationsOpenAt),
        registrationsCloseAt: fromInput(v.registrationsCloseAt),
        submissionsOpenAt: fromInput(v.submissionsOpenAt),
        submissionsCloseAt: fromInput(v.submissionsCloseAt),
      }),
    })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setError(data?.error ?? 'That did not save.')
    router.push(`/admin/hackathons/${data.id}`)
    router.refresh()
  }

  const rowButton = 'text-[length:var(--text-small)] font-medium text-[var(--color-critical)] underline underline-offset-4'

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Title">
            {(props) => (
              <Input
                {...props}
                required
                maxLength={160}
                value={v.title}
                onChange={(event) => {
                  set('title', event.target.value)
                  if (!slugTouched) set('slug', slugify(event.target.value))
                }}
              />
            )}
          </Field>
        </div>
        <Field label="Web address" hint="kiitnest.com/hackathons/…  Lowercase letters, numbers and hyphens.">
          {(props) => (
            <Input
              {...props}
              required
              maxLength={80}
              value={v.slug}
              onChange={(event) => {
                setSlugTouched(true)
                set('slug', event.target.value.toLowerCase())
              }}
            />
          )}
        </Field>
        <Field label="Stage">
          {(props) => (
            <Select {...props} value={v.status} onChange={(event) => set('status', event.target.value)}>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="sm:col-span-2">
          <Field label="One-line pitch" optional>
            {(props) => <Input {...props} maxLength={300} value={v.tagline} onChange={(event) => set('tagline', event.target.value)} />}
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Description" optional>
            {(props) => <Textarea {...props} rows={6} maxLength={20000} value={v.description} onChange={(event) => set('description', event.target.value)} />}
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Prize pool" optional hint="For example: ₹1,50,000 in total.">
            {(props) => <Input {...props} maxLength={1000} value={v.prizePoolSummary} onChange={(event) => set('prizePoolSummary', event.target.value)} />}
          </Field>
        </div>
      </section>

      <section aria-labelledby="schedule" className="grid gap-4 sm:grid-cols-2">
        <h2 id="schedule" className="text-[length:var(--text-body)] font-semibold sm:col-span-2">
          Schedule
        </h2>
        <Field label="Registrations open">{(props) => <Input {...props} type="datetime-local" value={v.registrationsOpenAt} onChange={(event) => set('registrationsOpenAt', event.target.value)} />}</Field>
        <Field label="Registrations close">{(props) => <Input {...props} type="datetime-local" value={v.registrationsCloseAt} onChange={(event) => set('registrationsCloseAt', event.target.value)} />}</Field>
        <Field label="Submissions open">{(props) => <Input {...props} type="datetime-local" value={v.submissionsOpenAt} onChange={(event) => set('submissionsOpenAt', event.target.value)} />}</Field>
        <Field label="Submissions close">{(props) => <Input {...props} type="datetime-local" value={v.submissionsCloseAt} onChange={(event) => set('submissionsCloseAt', event.target.value)} />}</Field>
      </section>

      <section aria-labelledby="teams" className="grid gap-4 sm:grid-cols-3">
        <h2 id="teams" className="text-[length:var(--text-body)] font-semibold sm:col-span-3">
          Teams
        </h2>
        <Field label="Smallest team">{(props) => <Input {...props} type="number" min={1} max={50} value={v.minTeamSize} onChange={(event) => set('minTeamSize', Number(event.target.value))} />}</Field>
        <Field label="Largest team">{(props) => <Input {...props} type="number" min={1} max={50} value={v.maxTeamSize} onChange={(event) => set('maxTeamSize', Number(event.target.value))} />}</Field>
        <label className="flex min-h-[2.75rem] items-center gap-3 self-end text-[length:var(--text-small)]">
          <input type="checkbox" className="size-[1.125rem] accent-[var(--color-signal)]" checked={v.allowSolo} onChange={(event) => set('allowSolo', event.target.checked)} />
          Allow solo entries
        </label>
      </section>

      <section aria-labelledby="tracks" className="flex flex-col gap-3">
        <h2 id="tracks" className="text-[length:var(--text-body)] font-semibold">
          Sponsor tracks
        </h2>
        {v.tracks.length === 0 && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">No tracks. Teams enter the hackathon as a whole.</p>}
        {v.tracks.map((track, index) => (
          <div key={track.id} className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3 sm:grid-cols-3">
            <Field label="Track name">{(props) => <Input {...props} maxLength={80} value={track.name} onChange={(event) => set('tracks', v.tracks.map((t, i) => (i === index ? { ...t, name: event.target.value } : t)))} />}</Field>
            <Field label="Prize" optional>{(props) => <Input {...props} maxLength={120} value={track.prize ?? ''} onChange={(event) => set('tracks', v.tracks.map((t, i) => (i === index ? { ...t, prize: event.target.value } : t)))} />}</Field>
            <div className="flex items-end">
              <button type="button" className={rowButton} onClick={() => set('tracks', v.tracks.filter((_, i) => i !== index))}>
                Remove track
              </button>
            </div>
            <div className="sm:col-span-3">
              <Field label="What it is" optional>{(props) => <Input {...props} maxLength={500} value={track.description} onChange={(event) => set('tracks', v.tracks.map((t, i) => (i === index ? { ...t, description: event.target.value } : t)))} />}</Field>
            </div>
          </div>
        ))}
        {v.tracks.length < 12 && (
          <div>
            <Button type="button" variant="secondary" size="sm" onClick={() => set('tracks', [...v.tracks, { id: '', name: '', description: '' }])}>
              Add a track
            </Button>
          </div>
        )}
      </section>

      <section aria-labelledby="rubric" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rubric" className="text-[length:var(--text-body)] font-semibold">
            Judging rubric
          </h2>
          <p role="status" className={`text-[length:var(--text-small)] font-medium ${v.judgingCriteria.length === 0 || total === 100 ? 'text-[var(--color-ink-soft)]' : 'text-[var(--color-critical)]'}`}>
            {v.judgingCriteria.length === 0 ? 'No criteria yet' : `Weights add up to ${total} of 100`}
          </p>
        </div>
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Judges mark each criterion from 1 to 10. A project&rsquo;s total is the weighted average. The weights must add up to 100.</p>
        {v.judgingCriteria.map((c, index) => (
          <div key={c.id || index} className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--color-line)] p-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Field label="Criterion">{(props) => <Input {...props} maxLength={80} value={c.name} onChange={(event) => set('judgingCriteria', v.judgingCriteria.map((x, i) => (i === index ? { ...x, name: event.target.value } : x)))} />}</Field>
            </div>
            <Field label="Weight">{(props) => <Input {...props} type="number" min={1} max={100} value={Number.isFinite(c.weight) ? c.weight : ''} onChange={(event) => set('judgingCriteria', v.judgingCriteria.map((x, i) => (i === index ? { ...x, weight: Number(event.target.value) } : x)))} />}</Field>
            <div className="flex items-end">
              <button type="button" className={rowButton} onClick={() => set('judgingCriteria', v.judgingCriteria.filter((_, i) => i !== index))}>
                Remove
              </button>
            </div>
            <div className="sm:col-span-4">
              <Field label="What judges look for" optional>{(props) => <Input {...props} maxLength={500} value={c.description} onChange={(event) => set('judgingCriteria', v.judgingCriteria.map((x, i) => (i === index ? { ...x, description: event.target.value } : x)))} />}</Field>
            </div>
          </div>
        ))}
        {v.judgingCriteria.length < 12 && (
          <div>
            <Button type="button" variant="secondary" size="sm" onClick={() => set('judgingCriteria', [...v.judgingCriteria, { id: '', name: '', weight: 0, description: '' }])}>
              Add a criterion
            </Button>
          </div>
        )}
      </section>

      <section aria-labelledby="gallery" className="flex flex-col gap-1">
        <h2 id="gallery" className="text-[length:var(--text-body)] font-semibold">
          Gallery
        </h2>
        <label className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)]">
          <input type="checkbox" className="size-[1.125rem] accent-[var(--color-signal)]" checked={v.galleryPublic} onChange={(event) => set('galleryPublic', event.target.checked)} />
          Show the project gallery publicly before results are announced
        </label>
        <label className="flex min-h-[2.75rem] items-center gap-3 text-[length:var(--text-small)]">
          <input type="checkbox" className="size-[1.125rem] accent-[var(--color-signal)]" checked={v.communityVotingEnabled} onChange={(event) => set('communityVotingEnabled', event.target.checked)} />
          Let the community vote in the gallery
        </label>
      </section>

      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" loading={busy}>
          {editing ? 'Save changes' : 'Create hackathon'}
        </Button>
      </div>
    </form>
  )
}
