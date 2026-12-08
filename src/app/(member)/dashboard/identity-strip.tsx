import Link from 'next/link'
import { identityLine } from '@/components/shell/nav-config'

/** The profile facts the dashboard counts toward "complete". Each is a real column; nothing is invented. */
export type ProfileFacts = {
  school: string | null
  graduationYear: number | null
  bio: string | null
  skills: string[]
  interests: string[]
  goals: string[]
}

export function profileProgress(p: ProfileFacts, platformRole = 'student'): { done: number; total: number } {
  // Non-student/non-alumni roles aren't asked for a graduation year.
  const tracksGradYear = platformRole === 'student' || platformRole === 'founder' || platformRole === 'alumni'
  const checks = [
    Boolean(p.school),
    ...(tracksGradYear ? [Boolean(p.graduationYear)] : []),
    Boolean(p.bio?.trim()),
    p.skills.length > 0,
  ]
  return { done: checks.filter(Boolean).length, total: checks.length }
}

/**
 * Who this dashboard belongs to: name, role and stage, school and year, and how much of the profile is filled in.
 * The count is the number of profile fields with an answer, so it only moves when the member does something.
 */
export function IdentityStrip({
  platformRole,
  journeyStage,
  profile,
  note,
}: {
  platformRole: string
  journeyStage: string | null
  profile: ProfileFacts
  /** A short honest status after the role, e.g. a mentor whose profile is still in review. */
  note?: string
}) {
  const { done, total } = profileProgress(profile, platformRole)
  const where = [profile.school, profile.graduationYear ? `Class of ${profile.graduationYear}` : null].filter(Boolean).join(' · ')
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <p className="min-w-0 text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">
          <span className="font-medium text-[var(--color-ink)]">{identityLine(platformRole, journeyStage)}</span>
          {note && <span> · {note}</span>}
          {where && <span> · {where}</span>}
        </p>
      </div>
      {done < total && (
        <Link
          href="/dashboard/account"
          className="ml-auto inline-flex min-h-[2.75rem] items-center gap-2 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4"
        >
          <span
            role="img"
            aria-label={`Profile ${done} of ${total} complete`}
            className="relative h-[0.375rem] w-[4rem] overflow-hidden rounded-full bg-[var(--color-line)]"
          >
            <span className="absolute inset-y-0 left-0 bg-[var(--color-signal)]" style={{ width: `${(done / total) * 100}%` }} />
          </span>
          Profile {done} of {total}: finish it
        </Link>
      )}
    </div>
  )
}
