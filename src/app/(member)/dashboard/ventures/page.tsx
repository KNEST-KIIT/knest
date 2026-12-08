import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader } from '@/components/admin'
import { ButtonLink, EmptyState, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listMyVentures, MAX_VENTURES_PER_PERSON, STAGE_LABELS, TEMPLATE_LABELS } from '@/server/ventures/service'

export const metadata: Metadata = { title: 'My ventures' }
export const dynamic = 'force-dynamic'

const STATUS: Record<string, { tone: StatusTone; label: string }> = {
  draft: { tone: 'neutral', label: 'Draft' },
  published: { tone: 'positive', label: 'Public' },
  unpublished: { tone: 'critical', label: 'Taken down' },
}

export default async function MyVenturesPage() {
  await requireOnboardedUser('/dashboard/ventures')
  const rows = await listMyVentures()

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5">
      <PageHeader
        title="My ventures"
        description="List your idea, project or startup on KNEST and get a page of its own to share. No domain or hosting needed."
        actions={rows.length < MAX_VENTURES_PER_PERSON ? <ButtonLink href="/dashboard/ventures/new">New venture</ButtonLink> : undefined}
      />
      <p className="mb-6 text-[length:var(--text-small)]">
        <Link href="/dashboard/public-profile" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
          Set up your public profile
        </Link>{' '}
        to show your skills and your published ventures on one page.
      </p>

      {rows.length === 0 ? (
        <EmptyState heading="No ventures yet" body="Start with an idea. Choose a page style, write a line about it, and publish when you are ready." size="compact" action={<ButtonLink href="/dashboard/ventures/new" size="sm">Create your first venture</ButtonLink>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {rows.map((v) => (
            <li key={v.id}>
              <Link href={`/dashboard/ventures/${v.id}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-4 shadow-[var(--shadow-raised)] hover:border-[var(--color-line-strong)]">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold [overflow-wrap:anywhere]">{v.name}</span>
                  <Tag tone={STATUS[v.status]!.tone}>{STATUS[v.status]!.label}</Tag>
                </span>
                {v.tagline && <span className="text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{v.tagline}</span>}
                <span className="mt-auto text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                  {STAGE_LABELS[v.stage]} · {TEMPLATE_LABELS[v.template].name} · kiitnest.com/v/{v.slug}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
