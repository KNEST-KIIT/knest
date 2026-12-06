import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BackLink, Heading, Section } from '@/components/ui'
import { requireUser } from '@/server/auth/guards'
import { hasConfirmedFactor, staffMfaRequired, unusedRecoveryCodeCount } from '@/server/auth/mfa/service'
import { safeNext } from '@/lib/safe-next'
import { MfaPanel } from './mfa-panel'

export const metadata: Metadata = { title: 'Two-step verification' }

/**
 * The one page that works while a staff session still owes its second factor, which is why it sits under
 * the member area and not under /admin: the staff guards turn such a session away, and send it here.
 */
export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await requireUser('/dashboard/account/security')
  // Members have no second factor to manage. A page that exists only for staff answers 404 for everyone else.
  if (user.staffMfa === 'not-staff') notFound()
  const { next } = await searchParams

  const enrolled = await hasConfirmedFactor(user.id)
  const mode = user.staffMfa === 'needs-verify' ? 'verify' : enrolled ? 'done' : 'enrol'

  return (
    <Section>
      <div className="max-w-3xl">
        <BackLink href="/dashboard/account">Account</BackLink>
        <Heading as="h1" size="title" className="mt-2">
          Two-step verification
        </Heading>
        <p className="mt-2 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
          An extra code, from an app on your phone, when you sign in to the staff console.
        </p>
        <div className="mt-8">
          <MfaPanel
            mode={mode}
            enrolRequired={staffMfaRequired()}
            recoveryRemaining={enrolled ? await unusedRecoveryCodeCount(user.id) : 0}
            canReset={user.staffRole === 'super_admin'}
            next={safeNext(next)}
          />
        </div>
      </div>
    </Section>
  )
}
