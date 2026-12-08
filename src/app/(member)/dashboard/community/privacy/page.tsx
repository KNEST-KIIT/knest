import Link from 'next/link'
import { PrivacyNotice } from '@/components/community/privacy-notice'
import { retentionConfig } from '@/lib/community/retention'

export const metadata = { title: 'Community privacy notice' }
export const dynamic = 'force-dynamic'

/** Reachable before joining, so a member can read it first. The layout above already guards sign-in and the flag. */
export default function CommunityPrivacyPage() {
  const config = retentionConfig()
  return (
    <div className="mx-auto min-h-[60vh] max-w-4xl px-6 py-10 md:px-10 md:py-16">
      <Link href="/dashboard/community" className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
        Back to the community
      </Link>
      <div className="mt-4">
        <PrivacyNotice messageMonths={config.messageMonths} reportMonths={config.reportMonths} />
      </div>
    </div>
  )
}
