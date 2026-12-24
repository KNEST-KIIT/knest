import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Avatar, BackLink, ButtonLink, Heading, Tag } from '@/components/ui'
import { getSessionUser } from '@/server/auth/guards'
import { getMentorStanding } from '@/server/mentors/standing'
import { openRequestSlugs } from '@/server/mentors/requests'
import { EXPERTISE_OPTIONS } from '@/payload/fields/taxonomy'
import { getMentorBySlug } from '@/server/content/mentors'
import { safeHttpUrl } from '@/lib/safe-http-url'
import { breadcrumbs, buildPageMetadata, jsonLd, organizationRef, pageUrls } from '@/lib/seo'
import { AvailabilityBadge } from '../availability-badge'
import { RequestForm } from './request-form'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const mentor = await getMentorBySlug(slug)
  if (!mentor) return {}

  return buildPageMetadata({
    title: mentor.name,
    description: mentor.bio ?? `${mentor.name}, mentor at KNEST.`,
    path: `/mentors/${slug}`,
    type: 'profile',
    image: typeof mentor.photo === 'object' ? mentor.photo : undefined,
  })
}

function expertiseLabel(value: string): string {
  return EXPERTISE_OPTIONS.find((o) => o.value === value)?.label ?? value
}

export default async function MentorDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const mentor = await getMentorBySlug(slug)
  if (!mentor) notFound()

  // Asking is offered only when this profile is linked to a vetted account that is taking requests; otherwise the
  // visitor is sent to the team, who make the introduction by hand. Nobody reaches a dead end.
  const user = await getSessionUser()
  const takesRequests = Boolean(mentor.userId) && mentor.availability !== 'unavailable' && (await getMentorStanding(mentor.userId as string, mentor)).vetted
  const isSelf = Boolean(user && mentor.userId === user.id)
  const alreadyAsked = user && takesRequests ? (await openRequestSlugs(user.id)).includes(mentor.slug) : false
  const askTheTeam = `/contact?topic=mentor&mentor=${encodeURIComponent(mentor.slug)}`
  const linkedinHref = safeHttpUrl(mentor.linkedinUrl)
  const structured = jsonLd({
    '@graph': [
      {
        '@type': 'Person',
        name: mentor.name,
        url: pageUrls(`/mentors/${slug}`).alternates.canonical,
        ...(mentor.title ? { jobTitle: mentor.title } : {}),
        ...(mentor.bio ? { description: mentor.bio } : {}),
        ...(mentor.organization ? { worksFor: { '@type': 'Organization', name: mentor.organization } } : { worksFor: organizationRef() }),
        ...(linkedinHref ? { sameAs: [linkedinHref] } : {}),
      },
      breadcrumbs([
        ['Mentors', '/mentors'],
        [mentor.name, `/mentors/${slug}`],
      ]),
    ],
  })

  return (
    <div className="mx-auto w-full max-w-90 px-3 py-8 sm:px-6 md:px-10 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <BackLink href="/mentors" className="mb-6">All mentors</BackLink>
      <div className="flex flex-wrap items-start gap-4 sm:flex-nowrap sm:gap-6">
        <Avatar name={mentor.name} src={typeof mentor.photo === 'object' ? mentor.photo?.url : null} size="lg" />
        <div>
          <Heading as="h1" size="title">
            {mentor.name}
          </Heading>
          <p className="mt-1 text-[var(--color-ink-soft)]">
            {[mentor.title, mentor.organization].filter(Boolean).join(' · ')}
          </p>
          <div className="mt-3">
            <AvailabilityBadge availability={mentor.availability ?? 'limited'} />
          </div>
        </div>
      </div>

      {mentor.bio && <p className="mt-8 max-w-[60ch] text-[var(--color-ink-soft)]">{mentor.bio}</p>}

      <div className="mt-8 flex flex-wrap gap-2">
        {mentor.expertise.map((area) => (
          <Tag key={area} tone="archive">
            {expertiseLabel(area)}
          </Tag>
        ))}
      </div>

      <section aria-labelledby="ask-heading" className="mt-12 max-w-[60ch] border-t border-[var(--color-line)] pt-8">
        <Heading as="h2" size="heading" uppercase={false} id="ask-heading">
          Ask {mentor.name} for an introduction
        </Heading>
        {isSelf ? (
          <p className="mt-3 text-[var(--color-ink-soft)]">This is your public profile. Requests from members appear on your dashboard.</p>
        ) : !takesRequests ? (
          <>
            <p className="mt-3 text-[var(--color-ink-soft)]">
              {mentor.availability === 'unavailable' ? `${mentor.name} is not taking requests right now.` : `${mentor.name} is introduced through the KNEST team.`} Tell us what you need and we will find a fit.
            </p>
            <p className="mt-4">
              <ButtonLink href={askTheTeam}>Ask the KNEST team</ButtonLink>
            </p>
          </>
        ) : !user ? (
          <>
            <p className="mt-3 text-[var(--color-ink-soft)]">Sign in to ask {mentor.name} for an introduction. The mentor answers within 14 days and the KNEST team can see every request.</p>
            <p className="mt-4 flex flex-wrap gap-3">
              <ButtonLink href={`/login?next=${encodeURIComponent(`/mentors/${mentor.slug}`)}`}>Sign in to ask</ButtonLink>
              <ButtonLink href={`/signup?next=${encodeURIComponent(`/mentors/${mentor.slug}`)}`} variant="secondary">Create an account</ButtonLink>
            </p>
          </>
        ) : alreadyAsked ? (
          <>
            <p className="mt-3 text-[var(--color-ink-soft)]">You already asked {mentor.name}. You will be notified when they answer.</p>
            <p className="mt-4">
              <ButtonLink href="/dashboard/mentor-requests" variant="secondary">Follow your requests</ButtonLink>
            </p>
          </>
        ) : (
          <div className="mt-4">
            <RequestForm slug={mentor.slug} mentorName={mentor.name} needs={mentor.expertise.map((value) => ({ value, label: expertiseLabel(value) }))} defaultNeed="" />
          </div>
        )}
      </section>

      {linkedinHref && (
        <a
          href={linkedinHref}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex min-h-[var(--control-height-lg)] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-signal)] px-5 font-medium text-[var(--color-paper-raised)] transition-colors hover:bg-[var(--color-signal-deep)]"
        >
          Connect on LinkedIn<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </div>
  )
}
