import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHeader, Tabs } from '@/components/admin'
import { Avatar } from '@/components/ui/avatar'
import { Button, ButtonLink, EmptyState, Input, Select, Table, Tag } from '@/components/ui'
import { DownloadLink } from '@/components/staff/download-link'
import { Pagination } from '@/components/ui/pagination'
import { journeyStage, platformRole } from '@/db/schema'
import { formatDate } from '@/lib/dates'
import { humanize } from '@/lib/humanize'
import { pageInfo, parsePage } from '@/lib/pagination'
import { requireAdminArea } from '@/server/auth/guards'
import { listMemberSchools, listMembers, MEMBERS_PAGE_SIZE, parseMemberFilters } from '@/server/members/queries'
import { MemberActions } from './member-actions'
import { memberTabs } from './tabs'

export const metadata: Metadata = { title: 'Members — Admin' }
export const dynamic = 'force-dynamic'

type Params = { q?: string; staff?: string; inactive?: string; role?: string; stage?: string; school?: string; verified?: string; page?: string }

export default async function MembersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const me = await requireAdminArea('users')
  const params = await searchParams
  const filters = parseMemberFilters(params)
  const [result, schools] = await Promise.all([listMembers({ ...filters, page: parsePage(params.page) }), listMemberSchools()])
  const info = pageInfo(result.total, result.page, MEMBERS_PAGE_SIZE)

  const carried = new URLSearchParams()
  if (filters.q) carried.set('q', filters.q)
  if (filters.staffOnly) carried.set('staff', '1')
  if (filters.inactiveOnly) carried.set('inactive', '1')
  if (filters.role) carried.set('role', filters.role)
  if (filters.stage) carried.set('stage', filters.stage)
  if (filters.school) carried.set('school', filters.school)
  if (filters.verified) carried.set('verified', filters.verified)
  const hasFilters = carried.size > 0
  const hrefFor = (page: number) => {
    const next = new URLSearchParams(carried)
    if (page > 1) next.set('page', String(page))
    return `/admin/members${next.toString() ? `?${next}` : ''}`
  }
  const exportHref = `/api/admin/members/export${carried.toString() ? `?${carried}` : ''}`

  return (
    <div>
      <PageHeader
        title="People and access"
        description="Find an account, change a staff role, deactivate or reactivate it, or erase a person’s data. Each change ends that person’s sessions and is recorded in the audit trail with your reason."
        actions={<DownloadLink href={exportHref}>Export as CSV</DownloadLink>}
      />
      <Tabs
        label="People and access"
        current="/admin/members"
        items={memberTabs({ accounts: result.total })}
      />

      <nav aria-label="Quick views" className="flex flex-wrap gap-2">
        {[
          { label: 'Everyone', href: '/admin/members', on: !hasFilters },
          { label: 'Staff', href: '/admin/members?staff=1', on: filters.staffOnly && carried.size === 1 },
          { label: 'Not verified', href: '/admin/members?verified=no', on: filters.verified === 'no' && carried.size === 1 },
          { label: 'Deactivated', href: '/admin/members?inactive=1', on: filters.inactiveOnly && carried.size === 1 },
        ].map((view) => (
          <Link
            key={view.label}
            href={view.href}
            aria-current={view.on ? 'true' : undefined}
            className={`inline-flex min-h-[2.25rem] items-center rounded-full border px-3 text-[length:var(--text-small)] font-medium ${
              view.on
                ? 'border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--color-signal-deep)]'
                : 'border-[var(--color-line-strong)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-soft)]'
            }`}
          >
            {view.label}
          </Link>
        ))}
      </nav>

      <form key={carried.toString()} method="get" role="search" aria-label="Find members" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
        <label className="flex min-w-0 flex-col gap-1.5 text-[length:var(--text-small)] font-medium">
          Name or email
          <Input name="q" type="search" defaultValue={filters.q ?? ''} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[length:var(--text-small)] font-medium">
          Role
          <Select name="role" defaultValue={filters.role ?? ''}>
            <option value="">Any role</option>
            {platformRole.enumValues.map((v) => (
              <option key={v} value={v}>
                {humanize(v)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[length:var(--text-small)] font-medium">
          Stage
          <Select name="stage" defaultValue={filters.stage ?? ''}>
            <option value="">Any stage</option>
            {journeyStage.enumValues.map((v) => (
              <option key={v} value={v}>
                {humanize(v)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[length:var(--text-small)] font-medium">
          School
          <Select name="school" defaultValue={filters.school ?? ''}>
            <option value="">Any school</option>
            {schools.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[length:var(--text-small)] font-medium">
          Email
          <Select name="verified" defaultValue={filters.verified ?? ''}>
            <option value="">Any</option>
            <option value="yes">Verified</option>
            <option value="no">Not verified</option>
          </Select>
        </label>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-full">
        <label className="flex min-h-[44px] items-center gap-2 text-[length:var(--text-small)]">
          <input type="checkbox" name="staff" value="1" defaultChecked={filters.staffOnly} className="size-[1.125rem] accent-[var(--color-signal)]" /> Staff only
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-[length:var(--text-small)]">
          <input type="checkbox" name="inactive" value="1" defaultChecked={filters.inactiveOnly} className="size-[1.125rem] accent-[var(--color-signal)]" /> Deactivated only
        </label>
        <Button type="submit" variant="secondary">
          Apply filters
        </Button>
        {hasFilters && (
          <Link href="/admin/members" className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-semibold text-[var(--color-signal)] underline">
            Clear filters
          </Link>
        )}
        </div>
      </form>

      <p className="mt-4 text-[length:var(--text-small)] text-[var(--color-ink-muted)]" aria-live="polite">
        {result.total === 0 ? 'No accounts' : `${info.from}–${info.to} of ${result.total} accounts`}
      </p>

      {result.rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            heading="No accounts match"
            body={hasFilters ? 'No account matches these filters. Widen them or clear them to see everyone.' : 'Accounts appear here as people sign up.'}
            size="compact"
            action={hasFilters ? <ButtonLink href="/admin/members" variant="secondary" size="sm">Clear filters</ButtonLink> : undefined}
          />
        </div>
      ) : (
        <>
          <Table
            className="mt-4"
            rows={result.rows}
            rowKey={(m) => m.id}
            columns={[
              {
                header: 'Member',
                cell: (m) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name ?? m.email} size="xs" />
                    <div className="min-w-[12rem] max-w-[16rem] [overflow-wrap:anywhere]">
                      <p className="font-semibold">
                        <Link href={`/admin/members/${m.id}`} className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">
                          {m.name ?? '(no name)'}
                        </Link>
                      </p>
                      <p className="text-[var(--color-ink-muted)]">{m.email}</p>
                      {!m.emailVerified && <p className="text-[var(--color-ink-muted)]">Email not verified</p>}
                      {/* Active is the normal case, so only a deactivated account is marked; it saves a whole column. */}
                      {!m.isActive && (
                        <Tag tone="critical" className="mt-1">
                          Deactivated
                        </Tag>
                      )}
                    </div>
                  </div>
                ),
              },
              {
                header: 'Role and stage',
                cell: (m) => (
                  <div>
                    <p>{humanize(m.platformRole)}</p>
                    <p className="text-[var(--color-ink-muted)]">{m.journeyStage ? humanize(m.journeyStage) : 'No stage'}</p>
                    {m.staffRole && <Tag tone="signal" className="mt-1 whitespace-nowrap">Staff: {humanize(m.staffRole)}</Tag>}
                  </div>
                ),
              },
              { header: 'School', cell: (m) => m.school ?? <span className="text-[var(--color-ink-muted)]">Not given</span> },
              {
                header: 'Activity',
                cell: (m) => (
                  <div className="whitespace-nowrap">
                    <p>Joined {formatDate(m.createdAt)}</p>
                    <p className="text-[var(--color-ink-muted)]">{m.lastActiveAt ? `Last active ${formatDate(m.lastActiveAt)}` : 'Never signed in'}</p>
                  </div>
                ),
              },
              { header: 'Actions', cell: (m) => <MemberActions id={m.id} email={m.email} isActive={m.isActive} staffRole={m.staffRole} isSelf={m.id === me.id} /> },
            ]}
            renderCard={(m) => (
              <div className="flex flex-col gap-3">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-semibold">
                    {m.name ?? '(no name)'} {!m.isActive && <Tag tone="critical">Deactivated</Tag>}
                  </p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{m.email}</p>
                  <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                    {humanize(m.platformRole)}
                    {m.journeyStage ? ` · ${humanize(m.journeyStage)}` : ''}
                    {m.staffRole ? ` · Staff: ${humanize(m.staffRole)}` : ''}
                  </p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                    {m.school ? `${m.school} · ` : ''}Joined {formatDate(m.createdAt)} · {m.lastActiveAt ? `Last active ${formatDate(m.lastActiveAt)}` : 'Never signed in'}
                    {m.emailVerified ? '' : ' · Email not verified'}
                  </p>
                </div>
                <MemberActions id={m.id} email={m.email} isActive={m.isActive} staffRole={m.staffRole} isSelf={m.id === me.id} />
              </div>
            )}
          />
          <Pagination info={info} hrefFor={hrefFor} />
        </>
      )}
    </div>
  )
}
