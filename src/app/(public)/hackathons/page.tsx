import type { Metadata } from 'next'
import { ButtonLink, Heading, Section } from '@/components/ui'
import { getSessionUser } from '@/server/auth/guards'
import { listPublicHackathons } from '@/server/hackathons/actions'
import { HackathonCountdown } from './countdown'
import { buildPageMetadata } from '@/lib/seo'
import { Icon } from '@/components/ui/icon'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Hackathons',
    description: 'Hackathons run by KNEST for KIIT builders. Register, form or join a team, submit your project and see how the judges scored it.',
    path: '/hackathons',
  })
}

export default async function HackathonsPage() {
  const [hackathons, user] = await Promise.all([listPublicHackathons(), getSessionUser()])

  return (
    <Section>
      {/* Editorial Hero */}
      <div className="flex flex-col gap-3">
        <div className="inline-flex items-center gap-2">
          <span className="rounded-full bg-[var(--color-signal-wash)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--color-signal)]">
            KIIT Builder Arena
          </span>
          <span className="text-xs text-[var(--color-ink-muted)]">· Innovation Competitions</span>
        </div>

        <Heading as="h1" size="page">
          Hackathons &amp; Innovation Sprints
        </Heading>

        <p className="max-w-2xl text-[length:var(--text-body)] text-[var(--color-ink-soft)] leading-relaxed">
          Short build competitions for KIIT builders. Register, form or join a team, submit your
          project, and see how the judges scored it. Each hackathon page lists its own dates, team
          size, tracks and scoring rubric.
        </p>
      </div>

      {/* Differentiator Highlights Banner */}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-none border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-5">
          <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-signal)]">01 / REGISTER</span>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
            Sign in and register
          </h2>
          <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
            Registering takes a minute. You can read every hackathon without an account; you sign in to register, join a team or submit.
          </p>
        </div>

        <div className="rounded-none border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-5">
          <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-archive)]">02 / TEAMS</span>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
            Create or join a team
          </h2>
          <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
            Start a team and share its 6-character code, or join one with a code from a teammate. Each hackathon sets its own team size.
          </p>
        </div>

        <div className="rounded-none border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 sm:p-5">
          <span className="text-[length:var(--text-micro)] font-bold uppercase tracking-wider text-[var(--color-positive)]">03 / JUDGING</span>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-ink)]">
            A published rubric
          </h2>
          <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)] leading-relaxed">
            The criteria and their weights are on each hackathon page before you build. Results are announced there when judging ends.
          </p>
        </div>
      </div>

      {/* Active & Upcoming Hackathons */}
      <div className="mt-12">
        <div className="flex items-center justify-between mb-6">
          <div>
            <Heading as="h2" size="heading" uppercase={false}>
              Active Tournaments &amp; Sprints
            </Heading>
            <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
              Register individually or assemble your squad.
            </p>
          </div>
        </div>

        {hackathons.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]/40 p-10 text-center">
            <h3 className="mt-2 font-[family-name:var(--font-display)] text-lg font-bold text-[var(--color-ink)]">
              No hackathon is open right now
            </h3>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)] max-w-md mx-auto">
              When one opens it appears here, with registration, teams and submissions on the same page. Meanwhile, events are the best way to meet people to build with.
            </p>
            <div className="mt-4">
              <ButtonLink href="/events" size="sm">
                See upcoming events
              </ButtonLink>
              {!user && (
                <ButtonLink href="/signup?next=/hackathons" size="sm" variant="secondary" className="ml-3">
                  Create an account
                </ButtonLink>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {hackathons.map((h) => {
              const deadline =
                h.status === 'open' ? h.registrationsCloseAt : h.submissionsCloseAt
              const deadlineLabel =
                h.status === 'open' ? 'Registrations Close' : 'Submissions Close'

              return (
                <div
                  key={h.id}
                  className="group relative flex flex-col justify-between rounded-none border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 sm:p-6 transition-colors duration-200 hover:border-[var(--color-signal)]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-positive-wash)] px-2.5 py-0.5 text-[length:var(--text-micro)] font-bold text-[var(--color-positive)]">
                        <span className="size-[0.375rem] rounded-full bg-[var(--color-positive)]" />
                        {h.status.toUpperCase()}
                      </span>
                      {h.prizePoolSummary && (
                        <span className="font-mono text-xs font-bold text-[var(--color-signal)]">
                          {h.prizePoolSummary}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-[var(--color-ink)] group-hover:text-[var(--color-signal)] transition-colors">
                      {h.title}
                    </h3>

                    {h.tagline && (
                      <p className="mt-1 text-xs text-[var(--color-ink-soft)] line-clamp-2">
                        {h.tagline}
                      </p>
                    )}

                    {/* Tracks Badges */}
                    {h.tracks && h.tracks.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {h.tracks.slice(0, 3).map((t) => (
                          <span
                            key={t.id}
                            className="rounded-md border border-[var(--color-line)] bg-[var(--color-paper-soft)]/60 px-2 py-0.5 text-[length:var(--text-micro)] font-medium text-[var(--color-ink-muted)]"
                          >
                            {t.name}
                          </span>
                        ))}
                        {h.tracks.length > 3 && (
                          <span className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)] self-center">
                            +{h.tracks.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 border-t border-[var(--color-line)]/60 pt-4 flex flex-col gap-4">
                    {deadline && (
                      <HackathonCountdown targetDate={deadline} label={deadlineLabel} />
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        Teams: {h.minTeamSize === h.maxTeamSize ? `${h.minTeamSize} members` : `${h.minTeamSize}–${h.maxTeamSize} hackers`}
                      </span>
                      <ButtonLink href={`/hackathons/${h.slug}`} size="sm">
                        Open hackathon <Icon name="arrow-right" className="inline size-4 align-[-0.2em]" />
                      </ButtonLink>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Section>
  )
}
