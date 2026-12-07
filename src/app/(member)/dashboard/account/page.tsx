import type { Metadata } from 'next'
import Link from 'next/link'
import { and, eq } from 'drizzle-orm'
import { db } from '@/db/client'
import { accounts, userPhotos, users } from '@/db/schema'
import { staffRoleLabel } from '@/components/shell/nav-config'
import { requireUser } from '@/server/auth/guards'
import { canAccessArea } from '@/server/auth/roles'
import { googleConfigured } from '@/server/auth/providers'
import { ButtonLink, Heading, Section } from '@/components/ui'
import { syncAffiliation } from '@/server/members/affiliation'
import { AccountMethods } from './account-methods'
import { AffiliationCard } from './affiliation-card'
import { ProfileEditor } from './profile-editor'
import { Icon } from '@/components/ui/icon'

export const metadata: Metadata = { title: 'Your profile and account' }

const ROLE_LABELS: Record<string, string> = {
  student: 'Student Builder',
  founder: 'Founder',
  mentor: 'Mentor',
  investor: 'Investor',
  alumni: 'Alumni',
  partner: 'Partner',
  faculty: 'Faculty',
  other: 'Other',
}

const STAGE_LABELS: Record<string, string> = {
  exploring: 'Exploring',
  idea: 'Idea',
  validation: 'Validation',
  mvp: 'MVP / Prototype',
  early_revenue: 'Early revenue',
  scaling: 'Scaling',
  established: 'Established company',
}

export default async function AccountPage() {
  const user = await requireUser('/dashboard/account')
  const [affiliation, userRow, google, photoRow] = await Promise.all([
    syncAffiliation(user.id),
    db.query.users.findFirst({
      where: eq(users.id, user.id),
      columns: {
        id: true,
        email: true,
        passwordHash: true,
        platformRole: true,
        journeyStage: true,
        name: true,
        bio: true,
        school: true,
        organization: true,
        graduationYear: true,
        linkedinUrl: true,
        websiteUrl: true,
        skills: true,
      },
    }),
    db.query.accounts.findFirst({
      where: and(eq(accounts.userId, user.id), eq(accounts.provider, 'google')),
      columns: { provider: true },
    }),
    db.query.userPhotos.findFirst({ where: eq(userPhotos.userId, user.id), columns: { updatedAt: true } }),
  ])

  const managesContent = (['content', 'programs', 'startups', 'mentors', 'infrastructure'] as const).some((area) =>
    canAccessArea(user.staffRole, area),
  )
  const hasPassword = Boolean(userRow?.passwordHash)
  const initialProfile = {
    name: userRow?.name || '',
    email: userRow?.email || user.email || '',
    bio: userRow?.bio || '',
    school: userRow?.school || '',
    graduationYear: userRow?.graduationYear || null,
    linkedinUrl: userRow?.linkedinUrl || '',
    websiteUrl: userRow?.websiteUrl || '',
    skills: userRow?.skills || [],
    platformRole: userRow?.platformRole ? ROLE_LABELS[userRow.platformRole] ?? userRow.platformRole : 'Student Builder',
    journeyStage: userRow?.journeyStage ? STAGE_LABELS[userRow.journeyStage] ?? userRow.journeyStage : null,
  }

  return (
    <Section>
      <div className="max-w-5xl">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-signal)]">
          <Link href="/dashboard" className="hover:underline flex items-center gap-1">
            <Icon name="arrow-left" className="inline size-4 align-[-0.2em]" /> Back to workspace
          </Link>
          <span>/</span>
          <span className="text-[var(--color-ink-muted)]">Profile &amp; Settings</span>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Heading as="h1" size="page" className="tracking-tight">
              Builder Profile &amp; Settings
            </Heading>
            <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
              Manage your campus presence, technical superpowers, and institutional sign-in methods.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ButtonLink href="/onboarding?step=role" variant="secondary" size="sm">
              Change platform role
            </ButtonLink>
          </div>
        </div>

        {/* Only accounts holding a staff role see this; the screens behind it are gated again on the server. */}
        {user.staffRole && (
          <div className="mt-8 flex flex-col gap-4 border border-[var(--color-line-strong)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Heading as="h2" size="heading">
                Admin access
              </Heading>
              <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                You hold the <strong className="text-[var(--color-ink)]">{staffRoleLabel(user.staffRole)}</strong> role. The staff console
                lists only the screens this role may open.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ButtonLink href="/admin/overview" size="sm">
                Open staff console
              </ButtonLink>
              {managesContent && (
                <ButtonLink href="/admin" variant="secondary" size="sm">
                  Content management
                </ButtonLink>
              )}
            </div>
          </div>
        )}

        {/* Staff accounts manage their second factor here. A session that still owes it appears as a plain member. */}
        {user.staffMfa !== 'not-staff' && (
          <div className="mt-4 flex flex-col gap-3 border border-[var(--color-line-strong)] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Heading as="h2" size="heading">
                Two-step verification
              </Heading>
              <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
                {user.staffMfa === 'ok'
                  ? 'Set up an authenticator app so a stolen password cannot open the staff console.'
                  : 'The staff console is closed until you finish this step.'}
              </p>
            </div>
            <ButtonLink href="/dashboard/account/security" size="sm" variant={user.staffMfa === 'ok' ? 'secondary' : 'primary'}>
              Manage
            </ButtonLink>
          </div>
        )}

        {/* Builder Profile Studio */}
        <ProfileEditor initialProfile={initialProfile} initialPhotoVersion={photoRow ? photoRow.updatedAt.getTime() : null} />

        <AffiliationCard initial={affiliation} />

        {/* Sign-in & Authentication Methods */}
        <div className="mt-14 border-t border-[var(--color-line)] pt-10">
          <Heading as="h2" size="heading">
            Sign-in &amp; Security Credentials
          </Heading>
          <p className="mt-1 text-sm text-[var(--color-ink-soft)]">
            Choose how you authenticate on KNEST. Your applications, lab bookings, and founder data stay with this one account.
          </p>
          <p className="mt-2 text-xs font-mono text-[var(--color-ink-muted)]">
            Account email: <strong className="text-[var(--color-ink)]">{user.email}</strong>
          </p>

          <AccountMethods
            hasPassword={hasPassword}
            googleLinked={Boolean(google)}
            googleEnabled={googleConfigured()}
          />
        </div>
      </div>
    </Section>
  )
}
