import Link from 'next/link'
import { CardSwitch, UnblockButton } from '@/components/community/card-switch'
import { ArrowLeftIcon } from '@/components/community/icons'
import { IntroAction } from '@/components/community/intro-button'
import { MemberCard, type CardData } from '@/components/community/member-card'
import { SafetyMenu } from '@/components/community/safety-menu'
import { Button, ButtonLink, EmptyState, Field, Heading, Input, Select } from '@/components/ui'
import { COMMITMENT_LABELS, COMMITMENTS, parseDirectoryFilters, type DirectoryFilters } from '@/lib/community/cofounder'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listMembers, type MemberCard as MemberCardData } from '@/server/community/directory'
import { unwrap } from '@/server/community/page'
import { getMyState, listBlocked } from '@/server/community/service'

export const metadata = { title: 'Find a co-founder' }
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

const cardData = (m: MemberCardData): CardData => ({
  name: m.name,
  school: m.school,
  graduationYear: m.graduationYear,
  roleLabel: ROLE_LABELS[m.role] ?? 'Member',
  building: m.building,
  lookingFor: m.lookingFor,
  commitment: m.commitment,
  areas: m.areas,
  skills: m.skills,
  shared: m.shared,
  newHere: m.newHere,
})

function queryString(f: DirectoryFilters, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams()
  if (f.skill) q.set('skill', f.skill)
  if (f.school) q.set('school', f.school)
  if (f.commitment) q.set('commitment', f.commitment)
  if (f.lookingFor) q.set('lookingFor', f.lookingFor)
  if (f.sort !== 'relevance') q.set('sort', f.sort)
  for (const [k, v] of Object.entries(extra)) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ''
}

function Card({ m, as }: { m: MemberCardData; as?: 'li' }) {
  return (
    <MemberCard
      as={as}
      card={cardData(m)}
      headerAction={<SafetyMenu targetType="user" targetId={m.id} memberId={m.id} memberName={m.name} />}
      footer={<IntroAction memberId={m.id} memberName={m.name} connection={m.connection} />}
    />
  )
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireOnboardedUser('/dashboard/community/members')
  const params = await searchParams
  const filters = parseDirectoryFilters(params)
  const [directory, blocked, mine] = await Promise.all([listMembers(filters, params.before ?? null), listBlocked(), getMyState(user.id)])
  const data = unwrap(directory)
  const blockedList = unwrap(blocked).blocked
  const showing = Boolean(mine?.consentAt)
  const filtered = Boolean(filters.skill || filters.school || filters.commitment || filters.lookingFor)

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 md:px-10 md:py-16 space-y-10">
      <div>
        <Link href="/dashboard/community" className="inline-flex min-h-[44px] items-center gap-1 text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          <ArrowLeftIcon />
          Community
        </Link>
        <Heading as="h1" size="title" className="mt-1">
          Find a co-founder
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Builders who chose to be listed. Read a card, then send one short intro. Cards never show an email.</p>
      </div>

      <section aria-labelledby="my-card" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3">
        <Heading as="h2" size="heading">
          <span id="my-card">Your card</span>
        </Heading>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <CardSwitch initial={showing} />
          <ButtonLink href="/dashboard/community/profile" variant="secondary">
            {data.hasProfile ? 'Edit your co-founder card' : 'Write your co-founder card'}
          </ButtonLink>
        </div>
      </section>

      {data.recommended.length > 0 && (
        <section aria-labelledby="recommended">
          <Heading as="h2" size="heading">
            <span id="recommended">Recommended for you</span>
          </Heading>
          <p className="mt-1 text-[var(--color-ink-soft)]">Members who share your skills or focus areas.</p>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {data.recommended.map((m) => (
              <Card key={m.id} m={m} as="li" />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="directory">
        <Heading as="h2" size="heading">
          <span id="directory">{filtered ? 'Matching members' : 'All members'}</span>
        </Heading>
        <form method="get" className="mt-3 grid gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-white p-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Filter members">
          <Field label="Skill or focus area" optional>
            {(field) => <Input {...field} name="skill" defaultValue={filters.skill ?? ''} maxLength={60} className="min-w-0" />}
          </Field>
          <Field label="School" optional>
            {(field) => <Input {...field} name="school" defaultValue={filters.school ?? ''} maxLength={60} className="min-w-0" />}
          </Field>
          <Field label="Commitment" optional>
            {(field) => (
              <Select {...field} name="commitment" defaultValue={filters.commitment ?? ''}>
                <option value="">Any</option>
                {COMMITMENTS.map((c) => (
                  <option key={c} value={c}>
                    {COMMITMENT_LABELS[c]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Looking for" optional hint="Words in what they want in a co-founder.">
            {(field) => <Input {...field} name="lookingFor" defaultValue={filters.lookingFor ?? ''} maxLength={60} className="min-w-0" />}
          </Field>
          <Field label="Order by">
            {(field) => (
              <Select {...field} name="sort" defaultValue={filters.sort}>
                <option value="relevance">Best match, then newest</option>
                <option value="newest">Newest</option>
              </Select>
            )}
          </Field>
          <div className="flex flex-wrap items-end gap-2">
            <Button type="submit">Apply filters</Button>
            {(filtered || filters.sort !== 'relevance') && (
              <ButtonLink href="/dashboard/community/members" variant="ghost">
                Clear
              </ButtonLink>
            )}
          </div>
        </form>

        {data.members.length === 0 ? (
          <div className="mt-6">
            {filtered ? (
              <EmptyState
                heading="No members match those filters"
                body="Try fewer filters, or a broader skill. Members appear here when they choose to show their card."
                action={<ButtonLink href="/dashboard/community/members">Clear filters</ButtonLink>}
                className="min-h-[40vh]"
                headingLevel="h3"
              />
            ) : (
              <EmptyState
                heading="No cards here yet"
                body="Members appear here when they choose to show their card. Be the first: show yours above, and write what you are building and who you are looking for, so people know why to say hello."
                action={<ButtonLink href="/dashboard/community/profile">Write your card</ButtonLink>}
                className="min-h-[40vh]"
                headingLevel="h3"
              />
            )}
          </div>
        ) : (
          <>
            <ul className="mt-6 grid gap-4 md:grid-cols-2" aria-label="Member cards">
              {data.members.map((m) => (
                <Card key={m.id} m={m} as="li" />
              ))}
            </ul>
            {data.nextCursor && (
              <div className="mt-6">
                <ButtonLink href={`/dashboard/community/members${queryString(filters, { before: data.nextCursor })}`} variant="secondary">
                  More members
                </ButtonLink>
              </div>
            )}
          </>
        )}
      </section>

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
