import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PageHeader, Panel, TONE_FILL } from '@/components/admin'
import { Avatar } from '@/components/ui/avatar'
import { Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { requireAdminArea } from '@/server/auth/guards'
import { getStudentAccess } from '@/server/access/service'
import { getContentClient } from '@/server/content/payload-client'
import { getMemberDetail } from '@/server/members/detail'
import { roleLabel } from '@/server/members/role-catalogue'
import { MemberActions } from '../member-actions'

export const metadata: Metadata = { title: 'Account — Admin' }
export const dynamic = 'force-dynamic'

const APPLICATION_TONE: Record<string, StatusTone> = {
  draft: 'neutral',
  submitted: 'caution',
  under_review: 'signal',
  shortlisted: 'signal',
  interview: 'signal',
  waitlisted: 'neutral',
  accepted: 'positive',
  rejected: 'neutral',
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">{label}</dt>
      <dd className="mt-0.5 text-[length:var(--text-small)] text-[var(--color-ink)] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

export default async function MemberDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdminArea('users')
  const { id } = await params
  const member = await getMemberDetail(id)
  if (!member) notFound()
  const access = member.platformRole === 'student' ? await getStudentAccess(member.id) : null
  const programIds = [...new Set(member.applications.map((a) => a.programId).filter((pid) => Number.isInteger(pid) && pid > 0))]
  const programTitles = new Map<number, string>()
  if (programIds.length > 0) {
    try {
      const payload = await getContentClient()
      const found = await payload.find({ collection: 'programs', where: { id: { in: programIds } }, limit: programIds.length, depth: 0, overrideAccess: false })
      for (const p of found.docs) programTitles.set(Number(p.id), p.title)
    } catch {
      // Fallback to Program ID label if CMS lookup is unavailable
    }
  }
  const display = member.name?.trim() || member.email

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'People and access', href: '/admin/members' }, { label: display }]}
        title={display}
        meta={member.isActive ? <Tag tone="positive">Active</Tag> : <Tag tone="critical">Deactivated</Tag>}
        description={member.email}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Account" className="lg:col-span-2">
          <div className="flex items-start gap-4">
            <Avatar name={display} size="md" />
            <dl className="grid flex-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <Fact label="Email">
                {member.email}
                <span className="ml-2 inline-flex items-center gap-1 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                  <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${member.emailVerified ? TONE_FILL.positive : TONE_FILL.caution}`} />
                  {member.emailVerified ? 'Verified' : 'Not verified'}
                </span>
              </Fact>
              <Fact label="Member type">{humanize(member.platformRole)}</Fact>
              <Fact label="Stage">{member.journeyStage ? humanize(member.journeyStage) : 'Not chosen yet'}</Fact>
              <Fact label="School">{member.school ?? 'Not given'}</Fact>
              <Fact label="Graduation year">{member.graduationYear ?? 'Not given'}</Fact>
              <Fact label="KIIT affiliation">{humanize(member.affiliation)}</Fact>
              <Fact label="Joined">{formatDate(member.createdAt)}</Fact>
              <Fact label="Last active">{member.lastActiveAt ? formatDate(member.lastActiveAt) : 'Never signed in'}</Fact>
              <Fact label="Onboarding">{member.onboardingCompletedAt ? `Finished ${formatDate(member.onboardingCompletedAt)}` : 'Not finished'}</Fact>
              <Fact label="Signed in on">{member.activeSessions} {member.activeSessions === 1 ? 'device' : 'devices'}</Fact>
            </dl>
          </div>
        </Panel>

        <Panel title="Access" description="What this account can do in the console.">
          <dl className="flex flex-col gap-4">
            <Fact label="Staff role">{member.staffRole ? <Tag tone="signal">{roleLabel(member.staffRole)}</Tag> : 'None. A regular account.'}</Fact>
            {member.staffRole && (
              <Fact label="Second sign-in step">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${member.mfaOn ? TONE_FILL.positive : TONE_FILL.caution}`} />
                  {member.mfaOn ? 'Set up' : 'Not set up yet'}
                </span>
              </Fact>
            )}
            {member.platformRole === 'student' && (
              <Fact label="Incubation room">
                {access ? (
                  <>
                    <strong>{access.levelName}</strong>
                    {!access.isActive && <span className="text-[var(--color-ink-muted)]"> (switched off)</span>}
                    <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{access.rooms.length ? access.rooms.join(', ') : 'No rooms in this type yet'}</span>
                  </>
                ) : (
                  'None yet'
                )}
                <Link href={`/admin/access/students?q=${encodeURIComponent(member.email)}`} className="mt-1 block text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  Manage incubation room
                </Link>
              </Fact>
            )}
          </dl>
          <div className="mt-4 border-t border-[var(--color-line)] pt-4">
            <MemberActions id={member.id} email={member.email} isActive={member.isActive} staffRole={member.staffRole} isSelf={member.id === me.id} />
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Applications" description={member.applications.length === 0 ? 'None yet.' : `${member.applications.length} on record.`} bodyClassName="p-0">
          {member.applications.length === 0 ? (
            <p className="p-4 text-[var(--color-ink-muted)]">This person has not started an application.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {member.applications.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[length:var(--text-small)]">
                  <span>
                    <Link href={`/admin/applications/${a.id}`} className="font-medium text-[var(--color-signal)] underline underline-offset-4">
                      {programTitles.get(a.programId) ?? `Program ${a.programId}`}
                    </Link>
                    <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{a.submittedAt ? `Submitted ${formatDate(a.submittedAt)}` : `Updated ${formatDate(a.updatedAt)}`}</span>
                  </span>
                  <Tag tone={APPLICATION_TONE[a.status] ?? 'neutral'}>{humanize(a.status)}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="History" description="Changes made to this account by staff." bodyClassName="p-0">
          {member.history.length === 0 ? (
            <p className="p-4 text-[var(--color-ink-muted)]">No staff changes have been recorded for this account.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {member.history.map((h) => (
                <li key={h.id} className="px-4 py-3 text-[length:var(--text-small)]">
                  <div className="flex items-baseline justify-between gap-3">
                    <strong className="font-semibold">{humanize(h.action)}</strong>
                    <time dateTime={h.createdAt.toISOString()} className="shrink-0 text-[var(--color-ink-muted)]">
                      {formatDate(h.createdAt)}
                    </time>
                  </div>
                  <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">by {h.actorEmail}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
