import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Avatar, Heading, Tag } from '@/components/ui'
import { Icon } from '@/components/ui/icon'
import { safeHttpUrl } from '@/lib/safe-http-url'
import { breadcrumbs, buildPageMetadata, jsonLd, pageUrls } from '@/lib/seo'
import { getPublicProfile, STAGE_LABELS } from '@/server/ventures/service'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params
  const p = await getPublicProfile(handle)
  if (!p) return {}
  return buildPageMetadata({
    title: p.name,
    description: p.headline || `${p.name} on KNEST.`,
    path: `/u/${p.handle}`,
    type: 'profile',
  })
}

/** A student's public profile and portfolio. Shown only when they have published it; nothing private is read to build it. */
export default async function PublicProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params
  const p = await getPublicProfile(handle)
  if (!p) notFound()
  const links = [
    ['GitHub', safeHttpUrl(p.githubUrl)],
    ['LinkedIn', safeHttpUrl(p.linkedinUrl)],
    ['Website', safeHttpUrl(p.websiteUrl)],
  ].filter((l): l is [string, string] => Boolean(l[1]))
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Person',
        name: p.name,
        url: pageUrls(`/u/${p.handle}`).alternates.canonical,
        ...(p.headline ? { description: p.headline } : {}),
        ...(links.length > 0 ? { sameAs: links.map((l) => l[1]) } : {}),
      },
      breadcrumbs([
        ['Builders', '/ventures'],
        [p.name, `/u/${p.handle}`],
      ]),
    ],
  })

  return (
    <div className="mx-auto w-full max-w-160 px-6 py-16 md:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <div className="max-w-[68ch]">
        <div className="flex items-center gap-4">
          <Avatar name={p.name} size="lg" />
          <div className="min-w-0">
            <Heading as="h1" size="page" className="[overflow-wrap:anywhere]">
              {p.name}
            </Heading>
            {p.headline && <p className="mt-1 text-[length:var(--text-heading)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{p.headline}</p>}
          </div>
        </div>
        {(p.school || p.graduationYear) && (
          <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            {p.school}
            {p.school && p.graduationYear ? ', ' : ''}
            {p.graduationYear ? `class of ${p.graduationYear}` : ''}
          </p>
        )}

        {p.about && <p className="mt-6 whitespace-pre-wrap text-[length:var(--text-body)] leading-relaxed [overflow-wrap:anywhere]">{p.about}</p>}

        {p.skills.length > 0 && (
          <section className="mt-8" aria-labelledby="skills">
            <h2 id="skills" className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              Skills
            </h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {p.skills.map((s) => (
                <li key={s}>
                  <Tag tone="neutral">{s}</Tag>
                </li>
              ))}
            </ul>
          </section>
        )}

        {links.length > 0 && (
          <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[length:var(--text-body)]">
            {links.map(([label, href]) => (
              <li key={label} className="flex items-center gap-1.5">
                <Icon name="external" className="size-[1rem] text-[var(--color-ink-muted)]" />
                <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
                  {label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        {p.ventures.length > 0 && (
          <section className="mt-10" aria-labelledby="ventures">
            <h2 id="ventures" className="text-[length:var(--text-heading)] font-semibold">
              Ventures
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {p.ventures.map((v) => (
                <li key={v.slug}>
                  <Link href={`/v/${v.slug}`} className="flex h-full flex-col gap-1 rounded-[var(--radius-lg)] border border-[var(--color-line)] p-4 hover:border-[var(--color-line-strong)]">
                    <span className="font-semibold [overflow-wrap:anywhere]">{v.name}</span>
                    {v.tagline && <span className="text-[length:var(--text-small)] text-[var(--color-ink-soft)] [overflow-wrap:anywhere]">{v.tagline}</span>}
                    <span className="mt-auto text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{STAGE_LABELS[v.stage]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
