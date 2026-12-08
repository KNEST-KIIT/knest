import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/admin'
import { ButtonLink, EmptyState, Table, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { listHackathonsForAdmin } from '@/server/hackathons/console'

export const metadata: Metadata = { title: 'Hackathons — Admin' }
export const dynamic = 'force-dynamic'

const STATUS_TONE: Record<string, StatusTone> = { draft: 'neutral', open: 'positive', building: 'signal', judging: 'caution', completed: 'archive', archived: 'neutral' }

export default async function HackathonsPage() {
  const rows = await listHackathonsForAdmin()

  return (
    <div>
      <PageHeader
        title="Hackathons"
        description="Create a hackathon, follow who registered and what they submitted, assign judges, and read the ranking."
        actions={<ButtonLink href="/admin/hackathons/new">New hackathon</ButtonLink>}
      />
      {rows.length === 0 ? (
        <EmptyState heading="No hackathons yet" body="Create the first one: its schedule, tracks and judging rubric. Students can register once it is open." size="compact" action={<ButtonLink href="/admin/hackathons/new" size="sm">Create a hackathon</ButtonLink>} />
      ) : (
        <Table
          label="Hackathons"
          rows={rows}
          rowKey={(h) => h.id}
          columns={[
            {
              header: 'Hackathon',
              cell: (h) => (
                <Link href={`/admin/hackathons/${h.id}`} className="font-semibold text-[var(--color-signal)] underline-offset-4 hover:underline [overflow-wrap:anywhere]">
                  {h.title}
                </Link>
              ),
            },
            { header: 'Stage', cell: (h) => <Tag tone={STATUS_TONE[h.status] ?? 'neutral'}>{humanize(h.status)}</Tag> },
            { header: 'Registered', cell: (h) => <span className="tabular-nums">{h.registrations}</span> },
            { header: 'Teams', cell: (h) => <span className="tabular-nums">{h.teams}</span> },
            { header: 'Submitted', cell: (h) => <span className="tabular-nums">{h.submitted}</span> },
            { header: 'Submissions close', cell: (h) => (h.submissionsCloseAt ? formatDate(h.submissionsCloseAt) : <span className="text-[var(--color-ink-muted)]">Not set</span>) },
          ]}
          renderCard={(h) => (
            <div className="flex flex-col gap-1">
              <Link href={`/admin/hackathons/${h.id}`} className="font-semibold text-[var(--color-signal)] [overflow-wrap:anywhere]">
                {h.title}
              </Link>
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                {humanize(h.status)} · {h.registrations} registered · {h.teams} teams · {h.submitted} submitted
              </p>
            </div>
          )}
        />
      )}
    </div>
  )
}
