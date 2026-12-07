import { IntroAnswer } from '@/components/community/intro-answer'
import { ButtonLink, EmptyState, Heading, StatusBadge } from '@/components/ui'
import { INTRO_STATUS_LABELS } from '@/lib/community/cofounder'
import { nowMs } from '@/lib/clock'
import { timeAgo } from '@/lib/community/time'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listIntros, type IntroView } from '@/server/community/connections'
import { unwrap } from '@/server/community/page'

export const metadata = { title: 'Intros' }
export const dynamic = 'force-dynamic'

const STATUS = {
  requested: { label: INTRO_STATUS_LABELS.requested, tone: 'caution' as const },
  accepted: { label: INTRO_STATUS_LABELS.accepted, tone: 'positive' as const },
  declined: { label: INTRO_STATUS_LABELS.declined, tone: 'neutral' as const },
  withdrawn: { label: INTRO_STATUS_LABELS.withdrawn, tone: 'neutral' as const },
}

function Row({ i, mode, now }: { i: IntroView; mode: 'incoming' | 'sent'; now: number }) {
  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]">
          {i.other.name}
          {i.other.school ? <span className="font-normal text-[var(--color-ink-muted)]"> · {i.other.school}</span> : null}
        </p>
        {i.other.building && <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">Building: {i.other.building}</p>}
        <p className="mt-2 whitespace-pre-wrap text-[var(--color-ink)] [overflow-wrap:anywhere]">{i.note}</p>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{timeAgo(i.createdAt, now)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-start gap-2">
        {mode === 'sent' && <StatusBadge status={i.status} config={STATUS} variant="pill" />}
        {(mode === 'incoming' || i.status === 'requested') && <IntroAnswer id={i.id} name={i.other.name} mode={mode} />}
      </div>
    </li>
  )
}

export default async function IntrosPage() {
  await requireOnboardedUser('/dashboard/community/intros')
  const { incoming, sent } = unwrap(await listIntros())
  const now = nowMs()
  return (
    <div className="mx-auto max-w-4xl px-6 py-10 md:px-10 md:py-16 space-y-10">
      <div>
        <Heading as="h1" size="title">
          Intros
        </Heading>
        <p className="mt-2 max-w-[56ch] text-[var(--color-ink-soft)]">Accept an intro to open a private conversation. Decline, and they are not told why.</p>
      </div>

      <section aria-labelledby="incoming">
        <Heading as="h2" size="heading">
          <span id="incoming">Waiting for your answer</span>
        </Heading>
        {incoming.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              size="compact"
              headingLevel="h3"
              heading="No intros waiting"
              body="When a member sends you an intro it shows up here. A clear co-founder card gets you better ones."
              action={<ButtonLink href="/dashboard/community/profile">Edit your card</ButtonLink>}
            />
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
            {incoming.map((i) => (
              <Row key={i.id} i={i} mode="incoming" now={now} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sent">
        <Heading as="h2" size="heading">
          <span id="sent">Intros you sent</span>
        </Heading>
        {sent.length === 0 ? (
          <p className="mt-2 text-[var(--color-ink-soft)]">
            You have not sent an intro yet. <a className="font-medium text-[var(--color-signal)] underline underline-offset-4" href="/dashboard/community/members">Find a co-founder</a>.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
            {sent.map((i) => (
              <Row key={i.id} i={i} mode="sent" now={now} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
