import type { Metadata } from 'next'
import { PageHeader } from '@/components/admin'
import { listAudienceChoices } from '@/server/notices/service'
import { NoticeComposer } from '../composer'

export const metadata: Metadata = { title: 'New notice — Admin' }
export const dynamic = 'force-dynamic'

export default async function NewNoticePage({ searchParams }: { searchParams: Promise<{ audience?: string; ref?: string }> }) {
  const params = await searchParams
  const choices = await listAudienceChoices()

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Notices', href: '/admin/notices' }, { label: 'New notice' }]}
        title="New notice"
        description="Write it, choose who it is for, and check the number it reaches. Nothing is sent until you confirm."
      />
      <NoticeComposer choices={choices} initialAudience={params.audience} initialRef={params.ref} />
    </div>
  )
}
