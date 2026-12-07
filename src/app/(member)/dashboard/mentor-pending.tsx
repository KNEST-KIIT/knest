import { eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { users } from '@/db/schema'
import { ButtonLink, Heading, Tag } from '@/components/ui'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import type { MentorStandingStatus } from '@/lib/mentors/standing'
import type { SessionUser } from '@/server/auth/guards'

const expertiseLabel = (value: string) => EXPERTISE_OPTIONS.find((o) => o.value === value)?.label ?? value
const AVAILABILITY_LABEL: Record<string, string> = { open: 'Open to requests', limited: 'Limited availability', unavailable: 'Not currently available' }

/**
 * What a mentor sees until the team has approved them (PM-03, PM-17): no mentor chrome, an honest status, the
 * answers they gave, and what happens next. Declined is said plainly with a way to talk to the team.
 */
export async function MentorPending({ user, status }: { user: SessionUser; status: Exclude<MentorStandingStatus, 'approved'> }) {
  const row = await db.query.users.findFirst({
    where: eq(users.id, user.id),
    columns: { organization: true, expertiseAreas: true, yearsOfExperience: true, mentorAvailability: true },
  })
  const declined = status === 'declined'
  const steps = [
    { label: 'You sent your profile', state: 'done' },
    { label: declined ? 'The team reviewed it' : 'The team reviews it', state: declined ? 'done' : 'current' },
    { label: 'You are approved and can receive requests from founders', state: 'next' },
  ] as const

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="mentor-status" className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm md:p-8">
        <p className="font-mono text-[length:var(--text-micro)] uppercase tracking-widest text-[var(--color-ink-muted)]">Mentor profile</p>
        <Heading as="h2" size="heading" uppercase={false} id="mentor-status" className="mt-1">
          {declined ? 'The team could not approve your profile for now' : 'Your profile is with the team'}
        </Heading>
        <p className="mt-3 max-w-[60ch] text-[var(--color-ink-soft)]">
          {declined
            ? 'You are not listed as a mentor and cannot receive requests. If you would like to talk it through, contact the team.'
            : 'Every mentor profile is read by a person before it goes live. Until then you are not listed as a mentor and nobody can send you requests. You will get a notification here when it is decided.'}
        </p>
        <ol className="mt-6 flex flex-col gap-3" aria-label="Review steps">
          {steps.map((step, index) => (
            <li key={step.label} aria-current={step.state === 'current' ? 'step' : undefined} className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--color-line-strong)] text-[length:var(--text-micro)] font-semibold text-[var(--color-ink)]">
                {index + 1}
              </span>
              <span className="text-[var(--color-ink)]">
                {step.label}
                <span className="ml-2 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{step.state === 'done' ? '(done)' : step.state === 'current' ? '(now)' : '(next)'}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/contact?topic=mentor" variant={declined ? 'primary' : 'secondary'}>
            Contact the mentor team
          </ButtonLink>
          <ButtonLink href="/dashboard/account" variant="secondary">
            Review your answers
          </ButtonLink>
        </div>
      </section>

      <section aria-labelledby="mentor-answers" className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <Heading as="h2" size="heading" uppercase={false} id="mentor-answers">
          What you told us
        </Heading>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Organization</dt>
            <dd className="mt-1 text-[var(--color-ink)] [overflow-wrap:anywhere]">{row?.organization || 'Not given'}</dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Availability</dt>
            <dd className="mt-1 text-[var(--color-ink)]">{row?.mentorAvailability ? AVAILABILITY_LABEL[row.mentorAvailability] : 'Not given'}</dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Years of experience</dt>
            <dd className="mt-1 text-[var(--color-ink)]">{row?.yearsOfExperience ?? 'Not given'}</dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Where you can help</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {row?.expertiseAreas?.length ? (
                row.expertiseAreas.map((area) => (
                  <Tag key={area} tone="archive" className="max-w-full">
                    {expertiseLabel(area)}
                  </Tag>
                ))
              ) : (
                <span className="text-[var(--color-ink)]">Not given</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="mentor-meanwhile">
        <Heading as="h2" size="heading" uppercase={false} id="mentor-meanwhile">
          While you wait
        </Heading>
        <p className="mt-2 max-w-[60ch] text-[var(--color-ink-soft)]">See what founders are working on, or come to a campus event.</p>
        <p className="mt-3 flex flex-wrap gap-3">
          <ButtonLink href="/startups" variant="secondary">
            Browse startups
          </ButtonLink>
          <ButtonLink href="/events" variant="secondary">
            See events
          </ButtonLink>
        </p>
      </section>
    </div>
  )
}
