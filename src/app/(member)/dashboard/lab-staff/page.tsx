import { notFound } from 'next/navigation'
import { inArray } from 'drizzle-orm'
import { db } from '@/db/client'
import { labs } from '@/db/schema'
import { PageHeader } from '@/components/admin'
import { ButtonLink, Card, EmptyState, Heading, Tag } from '@/components/ui'
import { rangeLabel } from '@/lib/lab-format'
import { requireOnboardedUser } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { isLabAttendanceQrEnabled, isLabBookingEnabled } from '@/server/features'
import { isLabAdmin, labsRunBy } from '@/server/labs/access'
import { listAllLabs, listRoster } from '@/server/labs/service'

export const metadata = { title: 'Your labs' }
export const dynamic = 'force-dynamic'

export default async function LabStaffHome() {
  if (!isLabBookingEnabled()) notFound()
  const user = await requireOnboardedUser('/dashboard/lab-staff')
  const admin = isLabAdmin((user.staffRole ?? null) as StaffRole | null)
  const mine = await labsRunBy(user.id)
  if (!admin && mine.length === 0) notFound()

  const roles = new Map(mine.map((m) => [m.labId, m.role]))
  const rows = admin ? await listAllLabs() : await db.select().from(labs).where(inArray(labs.id, mine.map((m) => m.labId)))
  const roster = await listRoster(user.id)

  return (
    <div className="mx-auto w-full max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8 space-y-8">
      <PageHeader
        title="Your labs"
        description="Approve booking requests, inspect attendance passes, and track upcoming sessions."
        actions={
          <>
            {isLabAttendanceQrEnabled() && (
              <ButtonLink href="/lab-device" variant="secondary" size="sm">
                Open scan screen
              </ButtonLink>
            )}
            {admin && (
              <ButtonLink href="/admin/labs" size="sm">
                Create and manage labs
              </ButtonLink>
            )}
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState heading="No labs yet" body="Labs appear here once a lab administrator creates them." size="compact" />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {rows.map((lab) => (
            <li key={lab.id}>
              <Card variant="panel" className="flex h-full flex-col justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] font-semibold text-[var(--color-ink)]">
                      {lab.name}
                    </p>
                    {!lab.isActive && <Tag tone="neutral">Closed for booking</Tag>}
                  </div>
                  <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                    {admin ? 'Lab administrator' : roles.get(lab.id) === 'head' ? 'Lab head' : 'Lab assistant'}
                  </p>
                </div>
                <div>
                  <ButtonLink href={`/dashboard/lab-staff/${lab.slug}`} variant="secondary" size="sm" iconAfter="arrow-right">
                    Open console
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="duties">
        <Heading as="h2" size="heading">
          <span id="duties">Your duties coming up</span>
        </Heading>
        {roster.length === 0 ? (
          <p className="mt-3 text-[var(--color-ink-muted)]">No bookings are assigned to you.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] shadow-[var(--shadow-raised)]">
            {roster.map(({ booking, labName, labSlug, memberName }) => (
              <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[length:var(--text-small)]">
                <span>
                  <strong>{labName}</strong>: {rangeLabel(booking.startsAt, booking.endsAt)} · {memberName ?? 'a member'}
                </span>
                <ButtonLink href={`/dashboard/lab-staff/${labSlug}`} variant="ghost" size="sm">
                  Open
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
