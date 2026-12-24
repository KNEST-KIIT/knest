import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { requireAdminArea } from '@/server/auth/guards'
import { HackathonForm } from '../hackathon-form'

export const metadata: Metadata = { title: 'New hackathon — Admin' }
export const dynamic = 'force-dynamic'

export default async function NewHackathonPage() {
  await requireAdminArea('hackathons')
  return (
    <div>
      <PageHeader crumbs={[{ label: 'Hackathons', href: '/admin/hackathons' }, { label: 'New hackathon' }]} title="New hackathon" description="Start as a draft: nothing is visible to students until you open registration." />
      <HackathonForm
        initial={{
          slug: '',
          title: '',
          tagline: '',
          description: '',
          status: 'draft',
          minTeamSize: 1,
          maxTeamSize: 4,
          allowSolo: true,
          registrationsOpenAt: null,
          registrationsCloseAt: null,
          submissionsOpenAt: null,
          submissionsCloseAt: null,
          prizePoolSummary: '',
          tracks: [],
          judgingCriteria: [],
          galleryPublic: false,
          communityVotingEnabled: false,
        }}
      />
    </div>
  )
}
