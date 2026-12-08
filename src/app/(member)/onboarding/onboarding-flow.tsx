'use client'

import { formRequest } from '@/lib/form-request'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { EXPERTISE_OPTIONS, SECTOR_OPTIONS } from '@/payload/fields/taxonomy'
import { Field, Input, Textarea } from '@/components/ui'
import type { JourneyStage, PlatformRole } from '@/server/auth/roles'
import { completionDestination } from '@/server/onboarding/destination'
import type { OnboardingPreview } from '@/server/onboarding/preview-types'
import { recommend } from '@/server/onboarding/recommend'
import { pickStartHere } from '@/server/onboarding/start-here'
import { GOALS, JOURNEY_STAGES, MENTOR_AVAILABILITY, PLATFORM_ROLES } from '@/server/onboarding/validation'
import { Chips, CheckRows, ChoiceRows } from './choices'
import {
  AVAILABILITY_DESCRIPTIONS,
  AVAILABILITY_LABELS,
  GOAL_DESCRIPTIONS,
  GOAL_LABELS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  STAGE_DESCRIPTIONS,
  STAGE_LABELS,
  STEP_LABELS,
} from './copy'
import { FinalFrame, OnboardingFrame, type SummaryItem } from './frame'
import { PathResult } from './path-result'

type Answers = {
  platformRole: PlatformRole | null
  goals: string[]
  journeyStage: JourneyStage | null
  interests: string[]
  name: string
  school: string
  linkedinUrl: string
  bio: string
  organization: string
  expertiseAreas: string[]
  mentorAvailability: string | null
}

type Props = {
  initial: Answers
  stagePrefill: JourneyStage | null
  /** Validated same-origin path the person was heading to; null if none. */
  next: string | null
  initialStep?: string
  /** Real programs, events and library items the last screen can point at. */
  preview: OnboardingPreview
}

async function postStep(
  step: string,
  data?: unknown,
): Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }> {
  try {
    const res = await formRequest('/api/onboarding/step', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ step, data }),
    })

    // A 401 means the session expired mid-flow. Sending them to log back in (with ?next= so they land back
    // on /onboarding) is the honest response: a generic "something went wrong" would hide that their answers
    // past this point were never saved.
    if (res.status === 401) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`
      return { ok: false, error: 'Your session expired. Redirecting to log in...' }
    }

    const body = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        ok: false,
        error: body.error ?? 'Something went wrong. Try again.',
        fieldErrors: body.fieldErrors,
      }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: 'Network error. Please check your connection and try again.' }
  }
}

const GOAL_OPTIONS = GOALS.map((v) => ({ value: v, label: GOAL_LABELS[v], description: GOAL_DESCRIPTIONS[v] }))
const ROLE_OPTIONS = PLATFORM_ROLES.map((v) => ({ value: v, label: ROLE_LABELS[v], description: ROLE_DESCRIPTIONS[v] }))
const STAGE_OPTIONS = JOURNEY_STAGES.map((v) => ({ value: v, label: STAGE_LABELS[v], description: STAGE_DESCRIPTIONS[v] }))
const SECTOR_CHOICES = SECTOR_OPTIONS.map((o) => ({ value: o.value, label: o.label }))
const EXPERTISE_CHOICES = EXPERTISE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))
const AVAILABILITY_OPTIONS = MENTOR_AVAILABILITY.map((v) => ({ value: v, label: AVAILABILITY_LABELS[v], description: AVAILABILITY_DESCRIPTIONS[v] }))

/**
 * Six adaptive steps, per CONTENT_SPEC.md section 4 and USER_JOURNEYS.md Journey 4. Mentors, investors and
 * partners skip the journey-stage step (they have no founder stage to report); mentors get a different
 * profile step. The step list is recomputed from the current role on every render, so changing the answer to
 * the first step immediately reshapes what follows.
 */
export function OnboardingFlow({ initial, stagePrefill, next, initialStep, preview }: Props) {
  const router = useRouter()
  const [answers, setAnswers] = useState<Answers>(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ linkedinUrl?: string; name?: string; school?: string; organization?: string; bio?: string }>({})
  const [skippedStagePrefillNotice, setSkippedStagePrefillNotice] = useState(Boolean(stagePrefill))
  const linkedinRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const schoolRef = useRef<HTMLInputElement>(null)
  const organizationRef = useRef<HTMLInputElement>(null)
  const bioRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!pending) {
      if (fieldErrors.name) {
        nameRef.current?.focus()
      } else if (fieldErrors.organization) {
        organizationRef.current?.focus()
      } else if (fieldErrors.school) {
        schoolRef.current?.focus()
      } else if (fieldErrors.linkedinUrl) {
        linkedinRef.current?.focus()
      } else if (fieldErrors.bio) {
        bioRef.current?.focus()
      }
    }
  }, [fieldErrors, pending])

  const isDirty = useMemo(() => JSON.stringify(answers) !== JSON.stringify(initial), [answers, initial])

  useEffect(() => {
    if (!isDirty || pending) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty, pending])

  const isPeopleRole = answers.platformRole === 'mentor' || answers.platformRole === 'investor' || answers.platformRole === 'partner'
  const isMentor = answers.platformRole === 'mentor'

  const steps = useMemo(() => {
    const list: string[] = ['role', 'goals']
    if (!isPeopleRole) list.push('stage')
    list.push('interests')
    list.push(isMentor ? 'mentor-profile' : 'profile')
    list.push('recommendation')
    return list
  }, [isPeopleRole, isMentor])

  const railSteps = useMemo(() => steps.map((key) => ({ key, label: STEP_LABELS[key] ?? key })), [steps])

  const [index, setIndex] = useState(() => Math.max(0, steps.indexOf(initialStep ?? 'role')))

  function goTo(nextIndex: number) {
    const step = steps[nextIndex]
    if (!step) return
    setIndex(nextIndex)
    const url = new URL(window.location.href)
    url.searchParams.set('step', step)
    window.history.replaceState(null, '', url.pathname + url.search)
  }

  const current = steps[index]

  function update<K extends keyof Answers>(key: K, value: Answers[K]) {
    setAnswers((prev) => ({ ...prev, [key]: value }))
  }

  async function advance(step: string, data?: unknown) {
    setPending(true)
    setError(null)
    setFieldErrors({})
    const result = await postStep(step, data)
    setPending(false)
    if (!result.ok) {
      if (result.fieldErrors && Object.keys(result.fieldErrors).length > 0) {
        setFieldErrors(result.fieldErrors)
        // An error for a field this step does not show must still reach the person, never fail silently.
        const shown = ['name', 'linkedinUrl', 'school', 'organization', 'bio']
        const hidden = Object.entries(result.fieldErrors).find(([key]) => !shown.includes(key))
        setError(hidden ? hidden[1] : null)
      } else {
        setError(result.error ?? 'Something went wrong. Try again.')
        setFieldErrors({})
      }
      return
    }
    if (index === steps.length - 1) return
    goTo(index + 1)
  }

  function back() {
    setError(null)
    setFieldErrors({})
    goTo(Math.max(0, index - 1))
  }

  // What the rail shows you have told us so far.
  const summary: SummaryItem[] = []
  if (answers.platformRole) summary.push({ label: 'You are', value: ROLE_LABELS[answers.platformRole] })
  if (answers.goals.length > 0) {
    const labels = answers.goals.slice(0, 2).map((g) => GOAL_LABELS[g as (typeof GOALS)[number]] ?? g)
    summary.push({ label: 'You want to', value: labels.join(', ') + (answers.goals.length > 2 ? ` and ${answers.goals.length - 2} more` : '') })
  }
  if (!isPeopleRole && answers.journeyStage) summary.push({ label: 'Stage', value: STAGE_LABELS[answers.journeyStage] })
  if (answers.interests.length > 0) {
    const labels = answers.interests.slice(0, 3).map((v) => SECTOR_OPTIONS.find((o) => o.value === v)?.label ?? v)
    summary.push({ label: 'Interested in', value: labels.join(', ') + (answers.interests.length > 3 ? ` and ${answers.interests.length - 3} more` : '') })
  }
  if (answers.name.trim()) summary.push({ label: 'Name', value: answers.name.trim() })

  const errorLine = error && (
    <p role="alert" className="mt-2 text-[length:var(--text-small)] font-medium text-[var(--color-critical)]">
      {error}
    </p>
  )

  const cancelHref = next === '/dashboard/account' || next === '/dashboard' ? next : null
  const cancelLabel = cancelHref === '/dashboard/account' ? 'Back to account' : 'Back to dashboard'
  const frame = { steps: railSteps, index, summary, pending, cancelHref, cancelLabel }

  if (current === 'role') {
    return (
      <OnboardingFrame
        {...frame}
        heading="Who are you?"
        subhead="This shapes what KNEST shows you. You can change it later."
        onContinue={() => advance('role', { platformRole: answers.platformRole })}
        canContinue={Boolean(answers.platformRole)}
      >
        <ChoiceRows label="Who are you" options={ROLE_OPTIONS} value={answers.platformRole} onChange={(v) => update('platformRole', v as PlatformRole)} />
        {errorLine}
      </OnboardingFrame>
    )
  }

  if (current === 'goals') {
    return (
      <OnboardingFrame
        {...frame}
        heading="What brings you here?"
        subhead="Pick everything that applies."
        onBack={back}
        onContinue={() => advance('goals', { goals: answers.goals })}
        canContinue={answers.goals.length > 0}
      >
        <CheckRows label="What brings you here" options={GOAL_OPTIONS} value={answers.goals} onChange={(v) => update('goals', v)} />
        {errorLine}
      </OnboardingFrame>
    )
  }

  if (current === 'stage') {
    return (
      <OnboardingFrame
        {...frame}
        heading="Where are you right now?"
        subhead="Be honest. No stage is too early."
        onBack={back}
        onContinue={() => advance('stage', { journeyStage: answers.journeyStage })}
        canContinue={Boolean(answers.journeyStage)}
      >
        {skippedStagePrefillNotice && (
          <div className="mb-2 rounded-[var(--radius-md)] bg-[var(--color-signal-wash)] px-3 py-1.5 text-[length:var(--text-small)]">
            You told us this on the way in. Change it if that is not right.{' '}
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => setSkippedStagePrefillNotice(false)}>
              Dismiss
            </button>
          </div>
        )}
        <ChoiceRows ladder label="Where are you right now" options={STAGE_OPTIONS} value={answers.journeyStage} onChange={(v) => update('journeyStage', v as JourneyStage)} />
        {errorLine}
      </OnboardingFrame>
    )
  }

  if (current === 'interests') {
    return (
      <OnboardingFrame
        {...frame}
        heading="What are you interested in?"
        subhead="This helps us suggest programs, events and people. Skip it if you are not sure."
        onBack={back}
        onContinue={() => advance('interests', { interests: answers.interests })}
        skip={() => advance('interests', { interests: initial.interests })}
      >
        <Chips label="What are you interested in" options={SECTOR_CHOICES} value={answers.interests} onChange={(v) => update('interests', v)} />
        {errorLine}
      </OnboardingFrame>
    )
  }

  const nameField = (
    <Field label="Name" error={fieldErrors.name}>
      {(p) => (
        <Input
          {...p}
          ref={nameRef}
          autoComplete="name"
          value={answers.name}
          onChange={(e) => {
            update('name', e.target.value)
            if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }))
          }}
          required
        />
      )}
    </Field>
  )

  const linkedinField = (
    <Field label="LinkedIn" optional error={fieldErrors.linkedinUrl}>
      {(p) => (
        <Input
          {...p}
          ref={linkedinRef}
          type="url"
          autoComplete="url"
          value={answers.linkedinUrl}
          onChange={(e) => {
            update('linkedinUrl', e.target.value)
            if (fieldErrors.linkedinUrl) setFieldErrors((prev) => ({ ...prev, linkedinUrl: undefined }))
          }}
        />
      )}
    </Field>
  )

  if (current === 'mentor-profile') {
    return (
      <OnboardingFrame
        {...frame}
        heading="Tell us about you"
        subhead="Only your name, expertise and availability are required."
        onBack={back}
        onContinue={() =>
          advance('mentor-profile', {
            name: answers.name,
            organization: answers.organization,
            expertiseAreas: answers.expertiseAreas,
            mentorAvailability: answers.mentorAvailability,
            linkedinUrl: answers.linkedinUrl,
          })
        }
        canContinue={Boolean(answers.name.trim()) && answers.expertiseAreas.length > 0 && Boolean(answers.mentorAvailability)}
      >
        <div className="flex flex-col gap-3">
          {nameField}
          <Field label="Organization" optional error={fieldErrors.organization}>
            {(p) => (
              <Input
                {...p}
                ref={organizationRef}
                maxLength={160}
                autoComplete="organization"
                value={answers.organization}
                onChange={(e) => {
                  update('organization', e.target.value)
                  if (fieldErrors.organization) setFieldErrors((prev) => ({ ...prev, organization: undefined }))
                }}
              />
            )}
          </Field>
          <div>
            <p className="mb-1 text-[length:var(--text-small)] font-semibold text-[var(--color-ink)]">What can founders come to you for?</p>
            <Chips label="What founders can come to you for" options={EXPERTISE_CHOICES} value={answers.expertiseAreas} onChange={(v) => update('expertiseAreas', v)} />
          </div>
          <div>
            <p className="mb-1 text-[length:var(--text-small)] font-semibold text-[var(--color-ink)]">Availability</p>
            <ChoiceRows label="Availability" options={AVAILABILITY_OPTIONS} value={answers.mentorAvailability} onChange={(v) => update('mentorAvailability', v)} />
          </div>
          {linkedinField}
        </div>
        {errorLine}
      </OnboardingFrame>
    )
  }

  if (current === 'profile') {
    return (
      <OnboardingFrame
        {...frame}
        heading="Tell us about you"
        subhead="Only your name is required. The rest helps people find you."
        onBack={back}
        onContinue={() =>
          advance('profile', {
            name: answers.name,
            school: answers.school,
            linkedinUrl: answers.linkedinUrl,
            bio: answers.bio,
          })
        }
        canContinue={Boolean(answers.name.trim())}
      >
        <div className="flex flex-col gap-3">
          {nameField}
          <Field label="School or department" optional error={fieldErrors.school}>
            {(p) => (
              <Input
                {...p}
                ref={schoolRef}
                maxLength={160}
                value={answers.school}
                onChange={(e) => {
                  update('school', e.target.value)
                  if (fieldErrors.school) setFieldErrors((prev) => ({ ...prev, school: undefined }))
                }}
              />
            )}
          </Field>
          {linkedinField}
          <Field label="A line about yourself" optional error={fieldErrors.bio} hint={`What are you interested in building, or figuring out? ${answers.bio.length} of 500 characters.`}>
            {(p) => (
              <Textarea
                {...p}
                ref={bioRef}
                maxLength={500}
                value={answers.bio}
                onChange={(e) => {
                  update('bio', e.target.value)
                  if (fieldErrors.bio) setFieldErrors((prev) => ({ ...prev, bio: undefined }))
                }}
              />
            )}
          </Field>
        </div>
        {errorLine}
      </OnboardingFrame>
    )
  }

  // current === 'recommendation'
  const result = recommend(answers.platformRole ?? 'student', answers.journeyStage)
  const items = pickStartHere(preview, isPeopleRole ? null : answers.journeyStage, answers.platformRole)
  const ctaLabel = next?.startsWith('/apply/') ? 'Continue to your application' : next === '/dashboard' ? 'Open your dashboard' : result.cta

  return (
    <FinalFrame steps={railSteps} index={index} summary={summary}>
      <PathResult
        result={result}
        items={items}
        ctaLabel={ctaLabel}
        pending={pending}
        error={error}
        onRestart={() => goTo(0)}
        onFinish={async () => {
          setPending(true)
          setError(null)
          const done = await postStep('complete')
          if (!done.ok) {
            // Never navigate on failure: /dashboard would bounce back to step 1 with no explanation (KN-14).
            setPending(false)
            setError(done.error ?? 'We could not finish setting up your account. Try again.')
            return
          }
          router.push(completionDestination(next, result.path, answers.journeyStage))
          router.refresh()
        }}
      />
    </FinalFrame>
  )
}
