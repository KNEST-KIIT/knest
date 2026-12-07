import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/admin'
import { requireOnboardedUser } from '@/server/auth/guards'
import { listMyVentures, MAX_VENTURES_PER_PERSON } from '@/server/ventures/service'
import { VentureForm } from '../venture-form'

export const metadata: Metadata = { title: 'New venture' }
export const dynamic = 'force-dynamic'

export default async function NewVenturePage() {
  await requireOnboardedUser('/dashboard/ventures/new')
  if ((await listMyVentures()).length >= MAX_VENTURES_PER_PERSON) redirect('/dashboard/ventures')

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5">
      <PageHeader crumbs={[{ label: 'My ventures', href: '/dashboard/ventures' }, { label: 'New venture' }]} title="New venture" description="It starts as a draft. Nothing is public until you publish it." />
      <VentureForm initial={{ name: '', slug: '', tagline: '', story: '', stage: 'idea', template: 'info', websiteUrl: '', contactEmail: '', launchOn: '', addressLocked: false }} />
    </div>
  )
}
