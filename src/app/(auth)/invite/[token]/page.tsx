import type { Metadata } from 'next'
import Link from 'next/link'
import { LogoutButton } from '@/components/layout/logout-button'
import { Alert, ButtonLink, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { getSessionUser } from '@/server/auth/guards'
import { previewInvite } from '@/server/members/invites'
import { roleLabel, ROLE_CATALOGUE } from '@/server/members/role-catalogue'
import { AcceptInvite } from './accept-invite'

// The link is private to one person: it must not be indexed, cached, or leak through a referrer.
export const metadata: Metadata = { title: 'Team invitation', robots: { index: false, follow: false }, referrer: 'no-referrer' }
export const dynamic = 'force-dynamic'

const DEAD: Record<'unknown' | 'expired' | 'accepted' | 'revoked', { title: string; body: string }> = {
  unknown: { title: 'This invitation link isn’t valid.', body: 'Check that you opened the whole link from the email. If it still fails, ask the person who invited you to send it again.' },
  expired: { title: 'This invitation has expired.', body: 'Invitations last 7 days. Ask the person who invited you to send a new one.' },
  accepted: { title: 'This invitation has already been used.', body: 'If that was you, log in and open the admin console.' },
  revoked: { title: 'This invitation was cancelled.', body: 'Ask the person who invited you if you should have a new one.' },
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const [invite, session] = await Promise.all([previewInvite(token), getSessionUser()])

  if (invite.state !== 'pending') {
    const dead = DEAD[invite.state]
    return (
      <div>
        <Heading as="h1" size="title">
          {dead.title}
        </Heading>
        <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{dead.body}</p>
        <div className="mt-6">
          <ButtonLink href={invite.state === 'accepted' ? '/login' : '/'} variant="secondary">
            {invite.state === 'accepted' ? 'Log in' : 'Back to the site'}
          </ButtonLink>
        </div>
      </div>
    )
  }

  const next = encodeURIComponent(`/invite/${token}`)
  const summary = ROLE_CATALOGUE.find((r) => r.role === invite.role)?.summary
  const sameAddress = session?.email?.toLowerCase() === invite.email

  return (
    <div>
      <p className="text-[length:var(--text-micro)] font-semibold uppercase tracking-widest text-[var(--color-signal)]">Team invitation</p>
      <Heading as="h1" size="title" className="mt-1">
        Join KNEST as {roleLabel(invite.role)}
      </Heading>
      <p className="mt-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
        {invite.invitedBy} invited <strong className="text-[var(--color-ink)] [overflow-wrap:anywhere]">{invite.email}</strong>.
        {summary ? ` ${summary}` : ''}
      </p>
      {invite.note && <blockquote className="mt-3 border-l-2 border-[var(--color-line-strong)] pl-3 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{invite.note}</blockquote>}
      <p className="mt-3 text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Open until {formatDate(invite.expiresAt)}. Staff accounts use a second sign-in step, which you set up the first time you open the console.</p>

      <div className="mt-6">
        {!session ? (
          <div className="flex flex-col gap-3">
            <p className="text-[length:var(--text-small)]">Use the address above to log in or create your account. The role is added when you come back to this page.</p>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href={`/login?next=${next}`}>Log in</ButtonLink>
              <ButtonLink href={`/signup?next=${next}`} variant="secondary">
                Create an account
              </ButtonLink>
            </div>
          </div>
        ) : sameAddress ? (
          <AcceptInvite token={token} roleLabel={roleLabel(invite.role)} />
        ) : (
          <div className="flex flex-col gap-3">
            <Alert tone="warning">
              You are signed in as <strong className="[overflow-wrap:anywhere]">{session.email}</strong>, but this invitation is for <strong className="[overflow-wrap:anywhere]">{invite.email}</strong>.
            </Alert>
            <div className="flex flex-wrap items-center gap-3">
              <LogoutButton className="min-h-[2.75rem] font-medium text-[var(--color-signal)] underline underline-offset-4" />
              <Link href="/dashboard" className="text-[length:var(--text-small)] text-[var(--color-ink-soft)] underline underline-offset-4">
                Stay signed in as {session.email}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
