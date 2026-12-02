import Link from 'next/link'
import { CardSwitch, UnblockButton } from '@/components/community/card-switch'
import { ArrowLeftIcon } from '@/components/community/icons'
import { SafetyMenu } from '@/components/community/safety-menu'
import { Avatar, ButtonLink, EmptyState, Heading, Tag } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { unwrap } from '@/server/community/page'
import { getMyState, listBlocked, listMembers } from '@/server/community/service'

export const metadata = { title: 'Community members' }
export const dynamic = 'force-dynamic'

const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  founder: 'Founder',
  mentor: 'Mentor',
  investor: 'Investor',
  alumni: 'Alumnus',
  partner: 'Partner',
  other: 'Member',
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const user = await requireOnboardedUser('/dashboard/community/members')
  const { before } = await searchParams
  const [directory, blocked, mine] = await Promise.all([listMembers(before ?? null), listBlocked(), getMyState(user.id)])
  const data = unwrap(directory)
  const blockedList = unwrap(blocked).blocked
  const showing = Boolean(mine?.consentAt)

  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-10">
      <div>
        <Link href="/dashboard/community" className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          Community
        </Link>
        <Heading as="h1" size="title" className="mt-1">
          Members
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Builders who chose to be listed. Read a card, then say hello in a thread. Cards never show an email.</p>
      </div>

      <section aria-labelledby="my-card" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
        <Heading as="h2" size="heading">
          <span id="my-card">Your card</span>
        </Heading>
        <div className="mt-2">
          <CardSwitch initial={showing} />
        </div>
      </section>

      {data.members.length === 0 ? (
        <EmptyState
          heading="No cards here yet"
          body="Members appear here when they choose to show their card. Be the first: show yours above, and write a line about what you are building in your profile so people know why to say hello."
          action={<ButtonLink href="/dashboard/account">Edit your profile</ButtonLink>}
          className="min-h-[40vh]"
        />
      ) : (
        <section aria-label="Member cards">
          <ul className="grid gap-4 sm:grid-cols-2">
            {data.members.map((m) => (
              <li key={m.id} className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar name={m.name} />
                    <div className="min-w-0">
                      <h2 className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-medium leading-snug [overflow-wrap:anywhere]">{m.name}</h2>
                      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                        {ROLE_LABELS[m.role] ?? 'Member'}
                        {m.school ? ` · ${m.school}` : ''}
                        {m.graduationYear ? ` · ${m.graduationYear}` : ''}
                      </p>
                    </div>
                  </div>
                  <SafetyMenu targetType="user" targetId={m.id} memberId={m.id} memberName={m.name} />
                </div>
                {m.newHere && (
                  <p className="mt-2">
                    <Tag tone="signal">New here</Tag>
                  </p>
                )}
                {m.building ? <p className="mt-2 text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{m.building}</p> : <p className="mt-2 text-[var(--color-ink-muted)]">Has not written what they are building yet.</p>}
                {m.skills.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-1" aria-label="Skills">
                    {m.skills.map((s) => (
                      <li key={s}>
                        <Tag>{s}</Tag>
                      </li>
                    ))}
                  </ul>
                )}
                {m.openTo.length > 0 && (
                  <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                    <span className="font-medium text-[var(--color-ink-soft)]">Looking for:</span> {m.openTo.join(', ').replace(/_/g, ' ')}
                  </p>
                )}
              </li>
            ))}
          </ul>
          {data.nextCursor && (
            <div className="mt-6">
              <ButtonLink href={`/dashboard/community/members?before=${encodeURIComponent(data.nextCursor)}`} variant="secondary">
                More members
              </ButtonLink>
            </div>
          )}
        </section>
      )}

      {blockedList.length > 0 && (
        <section aria-labelledby="blocked">
          <Heading as="h2" size="heading">
            <span id="blocked">People you have blocked</span>
          </Heading>
          <ul className="mt-3 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white">
            {blockedList.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="font-medium">{b.name}</span>
                <UnblockButton userId={b.id} name={b.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
