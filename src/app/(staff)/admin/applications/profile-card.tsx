import { Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'

export type ApplicantProfile = {
  name: string | null
  email: string
  school: string | null
  graduationYear: number | null
  journeyStage: string | null
  platformRole: string
  bio: string | null
  linkedinUrl: string | null
  websiteUrl: string | null
  emailVerified: Date | null
  createdAt: Date
}

/** Only http(s) links are made clickable: a profile URL is free text typed by the applicant. */
function safeHref(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-[var(--color-ink-muted)]">{label}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

/** Who the applicant is, as the reviewer needs it to judge fit: stage, school, background and where to read more. */
export function ProfileCard({ profile, earlierApplications, headingLevel = 'h2' }: { profile: ApplicantProfile; earlierApplications: number; headingLevel?: 'h2' | 'h3' }) {
  const linkedin = safeHref(profile.linkedinUrl)
  const website = safeHref(profile.websiteUrl)
  return (
    <section aria-label={`Applicant profile: ${profile.name ?? profile.email}`} className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-6">
      <Heading as={headingLevel} size="heading">
        Applicant
      </Heading>
      <dl className="mt-3 divide-y divide-[var(--color-line)] text-[length:var(--text-small)]">
        <Row label="Name">{profile.name ?? 'Not given'}</Row>
        <Row label="Email">
          {profile.email} <span className="text-[var(--color-ink-muted)]">({profile.emailVerified ? 'verified' : 'not verified'})</span>
        </Row>
        <Row label="Role">{humanize(profile.platformRole)}</Row>
        <Row label="Stage">{profile.journeyStage ? humanize(profile.journeyStage) : 'Not given'}</Row>
        <Row label="School">{profile.school ?? 'Not given'}</Row>
        <Row label="Graduation">{profile.graduationYear ?? 'Not given'}</Row>
        <Row label="Member since">{formatDate(profile.createdAt)}</Row>
        <Row label="Other applications">{earlierApplications === 0 ? 'None before this one' : `${earlierApplications} submitted before this one`}</Row>
        <Row label="Links">
          {linkedin || website ? (
            <span className="flex flex-col gap-1">
              {linkedin && (
                <a href={linkedin} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--color-signal)] underline">
                  LinkedIn (opens in a new tab)
                </a>
              )}
              {website && (
                <a href={website} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--color-signal)] underline">
                  Website (opens in a new tab)
                </a>
              )}
            </span>
          ) : (
            'None given'
          )}
        </Row>
      </dl>
      {profile.bio && (
        <div className="mt-4">
          <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-muted)]">About them</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[length:var(--text-small)]">{profile.bio}</p>
        </div>
      )}
    </section>
  )
}
