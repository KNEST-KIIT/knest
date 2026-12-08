import Link from 'next/link'
import { TONE_FILL } from '@/components/admin'
import { ScrollRegion } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { BOARD_CARDS_PER_COLUMN } from '@/server/applications/review-constants'

type Column = { status: string; total: number; cards: { id: string; applicant: string; programTitle: string; submittedAt: Date | null }[] }

const COLUMN_STYLE: Record<string, { label: string; tone: StatusTone }> = {
  submitted: { label: 'Submitted', tone: 'caution' },
  under_review: { label: 'Under review', tone: 'signal' },
  shortlisted: { label: 'Shortlisted', tone: 'signal' },
  interview: { label: 'Interview', tone: 'signal' },
  waitlisted: { label: 'Waitlisted', tone: 'neutral' },
  accepted: { label: 'Accepted', tone: 'positive' },
  rejected: { label: 'Not this time', tone: 'neutral' },
}
const DAY_MS = 86_400_000

/** The queue by stage. Each column states its true total, so a long stage is clear at a glance and links to its full list. */
export function ApplicationsBoard({ columns, carried }: { columns: Column[]; carried: URLSearchParams }) {
  return (
    <>
    <p className="mt-6 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
      {columns.length} stages. Scroll sideways to see them all.
    </p>
    <ScrollRegion label="Applications by stage" surface="page" className="mt-2 border-0">
      <ol className="flex gap-4 pb-2">
        {columns.map((column) => {
          const style = COLUMN_STYLE[column.status] ?? { label: column.status, tone: 'neutral' as StatusTone }
          const more = new URLSearchParams(carried)
          more.set('status', column.status)
          return (
            <li key={column.status} className="w-[17rem] shrink-0">
              <section aria-label={`${style.label}, ${column.total}`} className="flex max-h-[70vh] flex-col rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)]">
                <header className="flex items-center justify-between gap-2 px-3 py-2">
                  <h2 className="flex items-center gap-2 text-[length:var(--text-small)] font-semibold">
                    <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${TONE_FILL[style.tone]}`} />
                    {style.label}
                  </h2>
                  <span className="rounded-full bg-[var(--color-paper-raised)] px-2 py-0.5 text-[length:var(--text-micro)] font-semibold tabular-nums">{column.total}</span>
                </header>
                <ul className="flex flex-col gap-2 overflow-y-auto px-2 pb-2">
                  {column.cards.length === 0 && <li className="px-1 py-4 text-center text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Nothing here</li>}
                  {column.cards.map((card) => {
                    const waiting = (column.status === 'submitted' || column.status === 'under_review') && card.submittedAt ? Math.max(0, Math.floor((Date.now() - card.submittedAt.getTime()) / DAY_MS)) : null
                    return (
                      <li key={card.id}>
                        <Link
                          href={`/admin/applications/${card.id}`}
                          className="block rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-3 shadow-[var(--shadow-raised)] hover:border-[var(--color-line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--color-signal)]"
                        >
                          <span className="block text-[length:var(--text-small)] font-semibold [overflow-wrap:anywhere]">{card.applicant}</span>
                          <span className="mt-0.5 block text-[length:var(--text-micro)] text-[var(--color-ink-muted)] [overflow-wrap:anywhere]">{card.programTitle}</span>
                          <span className="mt-1 block text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">
                            {card.submittedAt ? `Submitted ${formatDate(card.submittedAt)}` : ''}
                            {waiting !== null && waiting >= 7 ? ` · waiting ${waiting} days` : ''}
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
                {column.total > BOARD_CARDS_PER_COLUMN && (
                  <footer className="border-t border-[var(--color-line)] px-3 py-2 text-[length:var(--text-small)]">
                    <Link href={`/admin/applications?${more}`} className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
                      Show all {column.total}
                    </Link>
                  </footer>
                )}
              </section>
            </li>
          )
        })}
      </ol>
    </ScrollRegion>
    </>
  )
}
