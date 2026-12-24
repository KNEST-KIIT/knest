'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formRequest } from '@/lib/form-request'
import { Alert, Card, Heading } from '@/components/ui'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/field'
import { BuilderCard } from '@/components/builder-card/builder-card'
import { Icon } from '@/components/ui/icon'

const COMMON_SKILLS = [
  'Full-stack Web',
  'Next.js / React',
  'Python',
  'AI / LLM Agents',
  'Mobile (Flutter / RN)',
  'Embedded & IoT',
  'Robotics',
  'Product Design',
  'Financial Modeling',
  'Growth & GTM',
  'BioTech',
  'Hardware CAD',
]

type ProfileData = {
  name: string
  email: string
  bio: string
  school: string
  graduationYear: number | null
  linkedinUrl: string
  websiteUrl: string
  skills: string[]
  platformRole: string
  journeyStage: string | null
}

export function ProfileEditor({ initialProfile, initialPhotoVersion }: { initialProfile: ProfileData; initialPhotoVersion: number | null }) {
  const router = useRouter()
  const [profile, setProfile] = useState<ProfileData>(initialProfile)
  const [photoVersion, setPhotoVersion] = useState<number | null>(initialPhotoVersion)
  const [newSkill, setNewSkill] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | undefined>(undefined)
  const nameRef = useRef<HTMLInputElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showGradYear = ['Student', 'Founder', 'Alumni', 'Student Builder'].includes(profile.platformRole)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  function addSkill(skill: string) {
    const trimmed = skill.trim()
    if (!trimmed || profile.skills.includes(trimmed)) return
    if (profile.skills.length >= 15) return
    setProfile((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }))
    setNewSkill('')
  }

  function removeSkill(skillToRemove: string) {
    setProfile((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skillToRemove),
    }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (pending) return
    if (!profile.name.trim()) {
      setNameError('Enter your full name.')
      nameRef.current?.focus()
      return
    }
    setPending(true)
    setMessage(null)
    setError(null)
    setNameError(undefined)

    try {
      const res = await formRequest('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile.name,
          bio: profile.bio,
          school: profile.school,
          graduationYear: profile.graduationYear ? Number(profile.graduationYear) : null,
          linkedinUrl: profile.linkedinUrl || null,
          websiteUrl: profile.websiteUrl || null,
          skills: profile.skills,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Could not update profile.')
      } else {
        setMessage('Your profile is up to date.')
        router.refresh()
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setMessage(null), 4000)
      }
    } catch {
      setError('Connection error. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-12">
      {/* Builder Card: designed, downloadable and printable, with the member's own photo */}
      <div className="lg:col-span-5">
        <Card variant="panel" padding="md" className="sticky top-6">
          <BuilderCard
            data={{
              name: profile.name,
              role: profile.platformRole,
              stage: profile.journeyStage,
              school: profile.school,
              graduationYear: profile.graduationYear ? Number(profile.graduationYear) : null,
              bio: profile.bio,
              skills: profile.skills,
              linkedinUrl: profile.linkedinUrl,
              websiteUrl: profile.websiteUrl,
            }}
            photoVersion={photoVersion}
            onPhotoVersion={setPhotoVersion}
          />
        </Card>
      </div>

      {/* Profile Studio Editor Form */}
      <div className="lg:col-span-7">
        <form
          onSubmit={handleSave}
          noValidate
          className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-6 shadow-[var(--shadow-raised)]"
        >
          <div className="border-b border-[var(--color-line)] pb-4">
            <Heading as="h2" size="heading" uppercase={false}>
              Profile Details
            </Heading>
            <p className="mt-0.5 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
              Keep your name, affiliation, and skills current across KNEST.
            </p>
          </div>

          {message && (
            <Alert tone="success" className="mt-4">
              {message}
            </Alert>
          )}

          {error && (
            <Alert tone="error" className="mt-4">
              {error}
            </Alert>
          )}

          <div className="mt-6 flex flex-col gap-4">
            <Field label="Full name" error={nameError}>
              {(field) => (
                <Input
                  {...field}
                  ref={nameRef}
                  type="text"
                  autoComplete="name"
                  value={profile.name}
                  onChange={(e) => {
                    setProfile({ ...profile, name: e.target.value })
                    if (nameError) setNameError(undefined)
                  }}
                  required
                />
              )}
            </Field>

            <div className={showGradYear ? 'grid grid-cols-1 gap-4 sm:grid-cols-2' : ''}>
              <Field label="School, department or organisation" optional>
                {(field) => (
                  <Input
                    {...field}
                    type="text"
                    placeholder="e.g. School of Computer Engineering"
                    value={profile.school}
                    onChange={(e) => setProfile({ ...profile, school: e.target.value })}
                  />
                )}
              </Field>

              {showGradYear && (
                <Field label="Expected graduation year" optional>
                  {(field) => (
                    <Input
                      {...field}
                      type="number"
                      inputMode="numeric"
                      placeholder="2026"
                      min="2000"
                      max="2035"
                      value={profile.graduationYear || ''}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          graduationYear: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  )}
                </Field>
              )}
            </div>

            <Field label="Bio and mission" optional hint={`${profile.bio.length} of 500 characters`}>
              {(field) => (
                <Textarea
                  {...field}
                  rows={3}
                  placeholder="What are you building or interested in building? Tell founders, mentors, and peers."
                  value={profile.bio}
                  onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                  maxLength={500}
                />
              )}
            </Field>

            {/* Skills manager */}
            <div>
              <Field label="Skills and tech stack" optional hint={`${profile.skills.length} of 15 added. Press Enter to add.`}>
                {(field) => (
                  <div className="flex gap-2">
                    <Input
                      {...field}
                      type="text"
                      placeholder="Add a skill, for example PyTorch or CAD"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addSkill(newSkill)
                        }
                      }}
                      className="min-w-0 flex-1"
                    />
                    <Button type="button" variant="secondary" size="sm" onClick={() => addSkill(newSkill)}>
                      Add
                    </Button>
                  </div>
                )}
              </Field>

              {/* Suggestions */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Suggestions:</span>
                {COMMON_SKILLS.filter((s) => !profile.skills.includes(s))
                  .slice(0, 6)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addSkill(s)}
                      className="inline-flex min-h-[2.25rem] items-center rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] px-2.5 text-[length:var(--text-micro)] font-medium text-[var(--color-ink-soft)] hover:bg-[var(--color-signal)]/10 hover:text-[var(--color-signal)]"
                    >
                      Add {s}
                    </button>
                  ))}
              </div>

              {/* Active skills, each removable */}
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Your skills">
                {profile.skills.map((skill) => (
                  <li
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/60 py-1 pl-2.5 pr-1 text-[length:var(--text-micro)] font-medium text-[var(--color-ink)]"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      className="inline-flex size-[1.5rem] items-center justify-center rounded text-[var(--color-ink-muted)] transition-colors hover:text-[var(--color-critical)]"
                      aria-label={`Remove ${skill}`}
                    >
                      <Icon name="x" className="size-[1rem]" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="LinkedIn URL" optional>
                {(field) => (
                  <Input
                    {...field}
                    type="url"
                    autoComplete="url"
                    placeholder="https://linkedin.com/in/username"
                    value={profile.linkedinUrl}
                    onChange={(e) => setProfile({ ...profile, linkedinUrl: e.target.value })}
                  />
                )}
              </Field>

              <Field label="Portfolio, GitHub or X URL" optional>
                {(field) => (
                  <Input
                    {...field}
                    type="url"
                    placeholder="https://github.com/username"
                    value={profile.websiteUrl}
                    onChange={(e) => setProfile({ ...profile, websiteUrl: e.target.value })}
                  />
                )}
              </Field>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end border-t border-[var(--color-line)] pt-4">
            <Button type="submit" loading={pending} className="min-w-[7rem] font-semibold">
              {pending ? 'Saving…' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

