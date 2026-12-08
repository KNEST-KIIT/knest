'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, Field, LiveRegion, Select, Textarea, Input } from '@/components/ui'
import { CARD_LIMITS, COMMITMENT_LABELS, COMMITMENTS, normaliseTag, type Commitment } from '@/lib/community/cofounder'
import { formRequest } from '@/lib/form-request'
import { MemberCard } from './member-card'

type Initial = { building: string; lookingFor: string; commitment: Commitment | null; areas: string[]; skills: string[]; school: string | null; name: string; consent: boolean }

/** Edits the co-founder part of the member's card, with a live preview of exactly what others will see. */
export function ProfileEditor({ initial }: { initial: Initial }) {
  const router = useRouter()
  const [building, setBuilding] = useState(initial.building)
  const [lookingFor, setLookingFor] = useState(initial.lookingFor)
  const [commitment, setCommitment] = useState<Commitment | ''>(initial.commitment ?? '')
  const [areasText, setAreasText] = useState(initial.areas.join(', '))
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [message, setMessage] = useState('')

  const areas = areasText
    .split(',')
    .map((t) => normaliseTag(t))
    .filter((t): t is string => t !== null)
    .filter((t, i, all) => all.indexOf(t) === i)
    .slice(0, CARD_LIMITS.areasMax)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    setPending(true)
    setErrors({})
    setMessage('')
    const res = await formRequest('/api/community/profile', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ building, lookingFor, commitment: commitment || null, areas: areasText }),
    })
    const data = (await res.json().catch(() => null)) as { error?: string; field?: string } | null
    setPending(false)
    if (!res.ok) {
      setErrors({ [data?.field ?? 'form']: data?.error ?? 'That did not save. Try again.' })
      return
    }
    setMessage('Your card is saved.')
    router.refresh()
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form onSubmit={save} aria-busy={pending} className="flex min-w-0 flex-col gap-4" aria-label="Your co-founder card">
        <Field label="What you are building" hint={`${building.length}/${CARD_LIMITS.buildingMax}. No links on a card.`} error={errors.building} optional>
          {(f) => <Textarea {...f} value={building} rows={4} onChange={(e) => setBuilding(e.target.value)} />}
        </Field>
        <Field label="What you want in a co-founder" hint={`${lookingFor.length}/${CARD_LIMITS.lookingForMax}`} error={errors.lookingFor} optional>
          {(f) => <Textarea {...f} value={lookingFor} rows={4} onChange={(e) => setLookingFor(e.target.value)} />}
        </Field>
        <Field label="Commitment" error={errors.commitment} optional>
          {(f) => (
            <Select {...f} value={commitment} onChange={(e) => setCommitment(e.target.value as Commitment | '')}>
              <option value="">Not said</option>
              {COMMITMENTS.map((c) => (
                <option key={c} value={c}>
                  {COMMITMENT_LABELS[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Focus areas" hint={`Separate with commas, up to ${CARD_LIMITS.areasMax}. Example: fintech, health, ai`} error={errors.areas} optional>
          {(f) => <Input {...f} value={areasText} onChange={(e) => setAreasText(e.target.value)} className="min-w-0" />}
        </Field>
        {errors.form && (
          <p role="alert" className="font-medium text-[var(--color-critical)]">
            {errors.form}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={pending}>
            Save card
          </Button>
          {/* The live region announces it; this copy is for people who can see it, next to the button they pressed. */}
          {message && !pending && (
            <span aria-hidden="true" className="font-medium text-[var(--color-positive)]">
              {message}
            </span>
          )}
        </div>
        <LiveRegion message={message} />
      </form>

      <section aria-labelledby="preview" className="min-w-0">
        <h2 id="preview" className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-medium">
          How others see it
        </h2>
        <p className="mb-3 mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          {initial.consent ? 'Your card is shown in the directory.' : 'Your card is hidden. Turn it on from the members page to be listed.'} Skills and school come from your profile.
        </p>
        <MemberCard preview card={{ name: initial.name, school: initial.school, building, lookingFor, commitment: commitment || null, areas, skills: initial.skills.slice(0, 6) }} />
      </section>
    </div>
  )
}
