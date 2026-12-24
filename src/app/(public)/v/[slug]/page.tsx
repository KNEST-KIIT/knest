import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Heading, Tag } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import { safeHttpUrl } from '@/lib/safe-http-url'
import { breadcrumbs, buildPageMetadata, jsonLd } from '@/lib/seo'
import { getPublishedVenture, STAGE_LABELS } from '@/server/ventures/service'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const venture = await getPublishedVenture(slug)
  if (!venture) return {}
  return buildPageMetadata({
    title: venture.name,
    description: venture.tagline || `${venture.name}, a venture on KNEST.`,
    path: `/v/${venture.slug}`,
  })
}

const DAY_MS = 86_400_000

/** Whole days from today to a calendar date, in India time. Negative once it has passed. */
function daysUntil(date: string): number {
  const todayIst = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayIst}T00:00:00Z`)) / DAY_MS)
}

function longDate(date: string): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

/**
 * A student's venture page. Everything on it is plain text the student wrote, shown as text, so it can never
 * carry markup. The three styles share this one layout and differ only in the block under the heading.
 */
export default async function VenturePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const v = await getPublishedVenture(slug)
  if (!v) notFound()
  const website = safeHttpUrl(v.websiteUrl)
  const days = v.template === 'releasing_soon' && v.launchOn ? daysUntil(v.launchOn) : null
  const structured = jsonLd(
    breadcrumbs([
      ['Ventures', '/ventures'],
      [v.name, `/v/${v.slug}`],
    ]),
  )

  return (
    <div className="mx-auto w-full max-w-160 px-6 py-16 md:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <div className="max-w-[68ch]">
        <div className="flex flex-wrap items-center gap-3">
          <Tag tone="signal">{STAGE_LABELS[v.stage]}</Tag>
          <Tag tone="archive">Student venture</Tag>
        </div>
        <Heading as="h1" size="page" className="mt-4 [overflow-wrap:anywhere]">
          {v.name}
        </Heading>
        {v.tagline && <p className="mt-3 text-[length:var(--text-subtitle)] leading-snug text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{v.tagline}</p>}
        {v.ownerName && (
          <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            By{' '}
            {v.ownerHandle ? (
              <Link href={`/u/${v.ownerHandle}`} className="font-semibold text-[var(--color-ink)] underline underline-offset-4">
                {v.ownerName}
              </Link>
            ) : (
              <span className="font-semibold text-[var(--color-ink)]">{v.ownerName}</span>
            )}
          </p>
        )}

        {v.template === 'releasing_soon' && v.launchOn && (
          <div className="mt-8 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-6">
            <p className="text-[length:var(--text-micro)] font-semibold uppercase tracking-widest text-[var(--color-signal)]">{days !== null && days < 0 ? 'Released' : 'Releasing soon'}</p>
            <p className="mt-1 font-[family-name:var(--font-display)] text-[length:var(--text-title)] font-semibold">{longDate(v.launchOn)}</p>
            {days !== null && days >= 0 && <p className="mt-1 text-[var(--color-ink-soft)]">{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</p>}
          </div>
        )}

        {v.story && <p className="mt-8 whitespace-pre-wrap text-[length:var(--text-body)] leading-relaxed [overflow-wrap:anywhere]">{v.story}</p>}

        {(website || (v.template === 'contact' && v.contactEmail)) && (
          <div className="mt-8 flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-5">
            {v.template === 'contact' && v.contactEmail && (
              <p className="flex items-center gap-2 text-[length:var(--text-body)]">
                <Icon name="user" className="size-[1.25rem] text-[var(--color-ink-muted)]" />
                <span>
                  Contact{' '}
                  <a href={`mailto:${v.contactEmail}`} className="font-semibold text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
                    {v.contactEmail}
                  </a>
                </span>
              </p>
            )}
            {website && (
              <p className="flex items-center gap-2 text-[length:var(--text-body)]">
                <Icon name="external" className="size-[1.25rem] text-[var(--color-ink-muted)]" />
                <a href={website} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--color-signal)] underline underline-offset-4 [overflow-wrap:anywhere]">
                  Visit the website<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            )}
          </div>
        )}

        <p className="mt-12 border-t border-[var(--color-line)] pt-4 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
          This page was made by a KNEST student and is their own. KNEST does not review it before it goes up.{' '}
          <Link href="/contact" className="underline underline-offset-4">
            Report a problem
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
