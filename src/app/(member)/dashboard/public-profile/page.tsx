import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Panel } from '@/components/admin'
import { requireOnboardedUser } from '@/server/auth/guards'
import { getMyPublicProfile } from '@/server/ventures/service'
import { PublicProfileForm } from './profile-form'

export const metadata: Metadata = { title: 'Public profile' }
export const dynamic = 'force-dynamic'

export default async function PublicProfilePage() {
  await requireOnboardedUser('/dashboard/public-profile')
  const { profile, account } = await getMyPublicProfile()
  const suggested = (account?.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5">
      <PageHeader crumbs={[{ label: 'Account', href: '/dashboard/account' }, { label: 'Public profile' }]} title="Public profile" description="A page of your own to share: your name, skills, links and published ventures. It is off until you turn it on." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <PublicProfileForm initial={{ handle: profile?.handle ?? suggested, headline: profile?.headline ?? '', about: profile?.about ?? '', githubUrl: profile?.githubUrl ?? '', isPublished: profile?.isPublished ?? false }} />
        </div>
        <Panel title="What people see" description="Only what is listed here.">
          <ul className="list-disc space-y-1 pl-5 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
            <li>Your name{account?.school ? `, ${account.school}` : ' and school'}</li>
            <li>Your skills{account?.skills?.length ? `: ${account.skills.slice(0, 5).join(', ')}` : ''}</li>
            <li>Your LinkedIn and website links, if you have added them to your account</li>
            <li>The headline, about text and GitHub link you write here</li>
            <li>Your published ventures</li>
          </ul>
          <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Never shown: your email address, your photo, your applications or anything private. Change your skills and links in your{' '}
            <Link href="/dashboard/account" className="font-semibold text-[var(--color-signal)] underline underline-offset-4">
              account
            </Link>
            .
          </p>
        </Panel>
      </div>
    </div>
  )
}
