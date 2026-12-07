import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/admin'
import { getHackathonForEdit } from '@/server/hackathons/console'
import { HackathonForm } from '../../hackathon-form'

export const metadata: Metadata = { title: 'Edit hackathon — Admin' }
export const dynamic = 'force-dynamic'

export default async function EditHackathonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const h = await getHackathonForEdit(id)
  if (!h) notFound()

  return (
    <div>
      <PageHeader crumbs={[{ label: 'Hackathons', href: '/admin/hackathons' }, { label: h.title, href: `/admin/hackathons/${h.id}` }, { label: 'Edit' }]} title="Edit hackathon" />
      <HackathonForm
        initial={{
          id: h.id,
          slug: h.slug,
          title: h.title,
          tagline: h.tagline ?? '',
          description: h.description ?? '',
          status: h.status,
          minTeamSize: h.minTeamSize,
          maxTeamSize: h.maxTeamSize,
          allowSolo: h.allowSolo,
          registrationsOpenAt: h.registrationsOpenAt?.toISOString() ?? null,
          registrationsCloseAt: h.registrationsCloseAt?.toISOString() ?? null,
          submissionsOpenAt: h.submissionsOpenAt?.toISOString() ?? null,
          submissionsCloseAt: h.submissionsCloseAt?.toISOString() ?? null,
          prizePoolSummary: h.prizePoolSummary ?? '',
          tracks: h.tracks,
          judgingCriteria: h.judgingCriteria,
          galleryPublic: h.galleryPublic,
          communityVotingEnabled: h.communityVotingEnabled,
        }}
      />
    </div>
  )
}
