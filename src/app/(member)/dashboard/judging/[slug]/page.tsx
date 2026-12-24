import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { ButtonLink, Tag } from '@/components/ui'
import { humanize } from '@/lib/humanize'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getHackathonBySlug, getMyJudgeQueue } from '@/server/hackathons/actions'
import { JudgeScorecard } from './judge-scorecard'

export const metadata: Metadata = {
  title: 'Judging queue',
}

export default async function JudgeConsolePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  await requireOnboardedUser(`/dashboard/judging/${slug}`)

  const hackathon = await getHackathonBySlug(slug)
  if (!hackathon) notFound()

  const assignments = await getMyJudgeQueue(hackathon.id)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8">
      <PageHeader
        crumbs={[{ label: 'Judging', href: '/dashboard/judging' }, { label: hackathon.title }]}
        title={`${hackathon.title} — Judging Queue`}
        meta={<Tag tone="signal">{humanize(hackathon.status)}</Tag>}
        description="Score each project across the weighted rubric criteria. Your evaluations are averaged with other committee judges to compute the final placement leaderboard."
        actions={
          <ButtonLink href={`/hackathons/${hackathon.slug}`} variant="secondary" size="sm">
            View hackathon
          </ButtonLink>
        }
      />

      <JudgeScorecard
        hackathonId={hackathon.id}
        criteria={hackathon.judgingCriteria}
        assignments={assignments}
        judgingOpen={hackathon.status === 'judging'}
      />
    </div>
  )
}
