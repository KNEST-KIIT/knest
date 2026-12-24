import type { Metadata } from 'next'
import Link from 'next/link'
import { EmptyState, Heading, Tag } from '@/components/ui'
import { listPublishedVentures, STAGE_LABELS } from '@/server/ventures/service'
import { buildPageMetadata } from '@/lib/seo'

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: 'Student ventures',
    description: 'Ideas, projects and startups from KIIT students, each with a page of its own.',
    path: '/ventures',
  })
}
export const dynamic = 'force-dynamic'

export default async function VenturesPage() {
  const rows = await listPublishedVentures()

  return (
    <div className="mx-auto w-full max-w-160 px-6 py-16 md:px-10">
      <Heading as="h1" size="page">
        Student ventures
      </Heading>
      <p className="mt-3 max-w-[60ch] text-[length:var(--text-subtitle)] leading-snug text-[var(--color-ink-soft)]">Ideas, projects and startups from students at KIIT, each with a page of its own.</p>

      {rows.length === 0 ? (
        <div className="mt-10">
          <EmptyState heading="No ventures yet" body="Students publish their ventures from their dashboard. Check back soon." size="compact" />
        </div>
      ) : (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {rows.map((v) => (
            <li key={v.slug}>
              <Link href={`/v/${v.slug}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-5 hover:border-[var(--color-line-strong)]">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold [overflow-wrap:anywhere]">{v.name}</span>
                  <Tag tone="signal">{STAGE_LABELS[v.stage]}</Tag>
                </span>
                {v.tagline && <span className="text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{v.tagline}</span>}
                {v.ownerName && <span className="mt-auto text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">By {v.ownerName}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
