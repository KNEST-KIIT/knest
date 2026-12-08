import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/admin'
import { EmptyState, Tag } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listMyJudging } from '@/server/hackathons/console'

export const metadata: Metadata = { title: 'Judging' }
export const dynamic = 'force-dynamic'

/** Every hackathon this person judges, with how much is left to mark. The way in to each scoring screen. */
export default async function JudgingIndexPage() {
  const user = await requireOnboardedUser('/dashboard/judging')
  const rows = await listMyJudging(user.id)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5">
      <PageHeader title="Judging" description="The hackathons you are judging. Open one to mark each project against its rubric." />
      {rows.length === 0 ? (
        <EmptyState heading="Nothing to judge" body="When the team makes you a judge, the hackathon appears here and you get an email." size="compact" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {rows.map((h) => {
            const left = Math.max(0, h.assigned - h.scored)
            return (
              <li key={h.slug}>
                <Link href={`/dashboard/judging/${h.slug}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)] hover:border-[var(--color-line-strong)]">
                  <span className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold [overflow-wrap:anywhere]">{h.title}</span>
                  <span className="flex flex-wrap items-center gap-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                    {left === 0 ? <Tag tone="positive">All marked</Tag> : <Tag tone="caution">{left} to mark</Tag>}
                    <span>
                      {h.scored} of {h.assigned} marked
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
