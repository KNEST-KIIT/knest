import { ButtonLink, EmptyState, Heading, LinkCard, StatusBadge } from '@/components/ui'
import type { StatusTone } from '@/components/ui'
import { formatDate, formatEventTime } from '@/lib/dates'
import { listUpcomingEvents } from '@/server/content/events'
import { listMyEnquiries } from '@/server/enquiries/mine'
import type { SessionUser } from '@/server/auth/guards'
import { NextStepCard } from './next-step-card'

const TOPIC_LABEL: Record<string, string> = {
  referral: 'Referral',
  mentor: 'Mentoring',
  partnership: 'Hosting a session',
  general: 'Question',
  program: 'Program',
  press: 'Press',
  support: 'Support',
}

const STATUS_CONFIG: Record<'new' | 'handled', { label: string; tone: StatusTone; sub: string }> = {
  new: { label: 'Received', tone: 'signal', sub: 'The KNEST team has it and will reply by email.' },
  handled: { label: 'Handled', tone: 'positive', sub: 'The team has picked this up.' },
}

const ACTIONS = [
  { href: '/contact?topic=referral', title: 'Refer a student or team', body: 'Tell us about a student or team with an idea worth a conversation. The team contacts them.' },
  { href: '/contact?topic=mentor', title: 'Offer to mentor', body: 'Say where you can help founders. The team reviews and gets back to you.' },
  { href: '/contact?topic=partnership', title: 'Host or co-host a session', body: 'Propose a workshop, a guest talk or a clinic for your department.' },
]

/**
 * The faculty dashboard (PM-08). Faculty are a role of their own, not a student without an idea: no stage strip, no
 * "start with events" line. Every action here goes through the contact form, which the team reads, and the list
 * below shows what the faculty member has sent and whether it has been picked up.
 */
export async function FacultyDashboard({ user, audience = 'faculty', notificationsSlot, runsLab = false }: { user: SessionUser; audience?: 'faculty' | 'other'; notificationsSlot?: React.ReactNode; runsLab?: boolean }) {
  const [sent, events] = await Promise.all([listMyEnquiries(user.id), listUpcomingEvents()])
  return (
    <div className="flex flex-col gap-10">
      {/* Someone who runs a lab already has their lab card on top; the referral pitch stays below under Ways to help. */}
      {!runsLab && (
        <NextStepCard
          eyebrow={audience === 'faculty' ? 'For faculty' : 'For collaborators'}
          heading="Bring your students and their ideas to KNEST."
          body="You see who is building before anyone else does. Refer a team, offer to mentor, or host a session; the team follows up with you by email."
          actionLabel="Refer a student or team"
          actionHref="/contact?topic=referral"
        />
      )}

      {notificationsSlot}

      <section aria-labelledby="faculty-actions">
        <Heading as="h2" size="heading" uppercase={false} id="faculty-actions">
          Ways to help
        </Heading>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {ACTIONS.map((action) => (
            <li key={action.href} className="flex">
              <LinkCard href={action.href} label={action.title} className="w-full !p-5">
                <p className="font-semibold text-[var(--color-ink)]">{action.title}</p>
                <p className="mt-1 text-sm text-[var(--color-ink-soft)]">{action.body}</p>
              </LinkCard>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="faculty-sent" className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <Heading as="h2" size="heading" uppercase={false} id="faculty-sent">
          What you have sent
        </Heading>
        {sent.length === 0 ? (
          <EmptyState
            headingLevel="h3"
            size="compact"
            className="mt-4"
            heading="Nothing sent yet"
            body="Referrals, mentoring offers and session ideas you send appear here, with whether the team has picked them up."
            action={<ButtonLink href="/contact?topic=referral">Send a referral</ButtonLink>}
          />
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {sent.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-4">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-sm font-semibold text-[var(--color-ink)]">{TOPIC_LABEL[row.topic] ?? 'Message'}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[var(--color-ink-soft)]">{row.message}</p>
                  <p className="mt-1 text-xs text-[var(--color-ink-muted)]">Sent {formatDate(row.createdAt)}</p>
                </div>
                <StatusBadge status={row.status} config={STATUS_CONFIG} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="faculty-events" className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading as="h2" size="heading" uppercase={false} id="faculty-events">
            Upcoming on campus
          </Heading>
          <ButtonLink href="/events" variant="secondary" size="sm">
            All events
          </ButtonLink>
        </div>
        {events.length === 0 ? (
          <EmptyState headingLevel="h3" className="border-none shadow-none" heading="No events scheduled" body="Workshops and demo days appear here once they are announced." action={<ButtonLink href="/contact?topic=partnership" variant="secondary">Propose a session</ButtonLink>} />
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.slice(0, 3).map((event) => (
              <LinkCard key={event.id} href={`/events/${event.slug}`} label={`View ${event.title}`} className="!p-4">
                <p className="text-sm font-semibold text-[var(--color-ink)] line-clamp-1">{event.title}</p>
                <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{formatEventTime(event.startsAt)}</p>
              </LinkCard>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
