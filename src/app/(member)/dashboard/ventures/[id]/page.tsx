import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader, Panel } from '@/components/admin'
import { Tag } from '@/components/ui'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getMyVenture } from '@/server/ventures/service'
import { VentureActions } from '../venture-actions'
import { VentureForm } from '../venture-form'

export const metadata: Metadata = { title: 'Edit venture' }
export const dynamic = 'force-dynamic'

export default async function EditVenturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  await requireOnboardedUser(`/dashboard/ventures/${id}`)
  const v = await getMyVenture(id)
  if (!v) notFound()

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5">
      <PageHeader
        crumbs={[{ label: 'My ventures', href: '/dashboard/ventures' }, { label: v.name }]}
        title={v.name}
        meta={v.status === 'published' ? <Tag tone="positive">Public</Tag> : v.status === 'unpublished' ? <Tag tone="critical">Taken down</Tag> : <Tag tone="neutral">Draft</Tag>}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <VentureForm
            initial={{
              id: v.id,
              name: v.name,
              slug: v.slug,
              tagline: v.tagline,
              story: v.story,
              stage: v.stage,
              template: v.template,
              websiteUrl: v.websiteUrl ?? '',
              contactEmail: v.contactEmail ?? '',
              launchOn: v.launchOn ?? '',
              addressLocked: v.publishedAt !== null,
            }}
          />
        </div>
        <Panel title="Publishing" description={v.status === 'published' ? 'Your page is live.' : 'Not public yet.'}>
          <VentureActions id={v.id} status={v.status} slug={v.slug} takenDown={v.status === 'unpublished'} reason={v.moderationReason} />
        </Panel>
      </div>
    </div>
  )
}
