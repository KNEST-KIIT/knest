import type { Metadata } from 'next'
import { PageHeader, Panel, Tabs, TONE_FILL } from '@/components/admin'
import { Avatar } from '@/components/ui/avatar'
import { EmptyState, Table, Tag } from '@/components/ui'
import type { StatusTone } from '@/components/ui/tag'
import { formatDate } from '@/lib/dates'
import { requireAdminArea } from '@/server/auth/guards'
import { listInvites, type InviteState } from '@/server/members/invites'
import { AREA_LABELS, areasFor, ROLE_CATALOGUE, roleLabel } from '@/server/members/role-catalogue'
import { listStaff } from '@/server/members/staff'
import { InviteActions } from '../invite-actions'
import { InviteForm } from '../invite-form'
import { memberTabs } from '../tabs'

export const metadata: Metadata = { title: 'Staff and roles — Admin' }
export const dynamic = 'force-dynamic'

const STATE_TONE: Record<InviteState, { tone: StatusTone; label: string }> = {
  pending: { tone: 'signal', label: 'Waiting for them' },
  expired: { tone: 'caution', label: 'Expired' },
  accepted: { tone: 'positive', label: 'Joined' },
  revoked: { tone: 'neutral', label: 'Cancelled' },
}

export default async function StaffAndRolesPage() {
  await requireAdminArea('users')
  const [staff, invites] = await Promise.all([listStaff(), listInvites()])
  const holders = new Map<string, number>()
  for (const person of staff) if (person.isActive) holders.set(person.staffRole, (holders.get(person.staffRole) ?? 0) + 1)
  const open = invites.filter((i) => i.state === 'pending' || i.state === 'expired')
  const superAdmins = holders.get('super_admin') ?? 0

  return (
    <div>
      <PageHeader title="People and access" description="Invite your team, give each person one role, and see what every role can open." />
      <Tabs
        label="People and access"
        current="/admin/members/staff"
        items={memberTabs({ staff: staff.length })}
      />

      {superAdmins < 2 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-caution)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>Only {superAdmins} active super admin.</strong> Invite a second one so nobody is locked out if an account is lost.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Roles" description="Each person holds one. A screen a role cannot open is hidden from them." className="lg:col-span-2" bodyClassName="p-0">
          <ul className="divide-y divide-[var(--color-line)]">
            {ROLE_CATALOGUE.map((r) => (
              <li key={r.role} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--color-ink)]">{r.label}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{r.summary}</p>
                  <ul className="mt-2 flex flex-wrap gap-1" aria-label={`${r.label} can open`}>
                    {areasFor(r.role).map((area) => (
                      <li key={area} className="rounded-full bg-[var(--color-paper-soft)] px-2 py-0.5 text-[length:var(--text-micro)] text-[var(--color-ink-soft)]">
                        {AREA_LABELS[area]}
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="shrink-0 text-[length:var(--text-small)] tabular-nums text-[var(--color-ink-soft)]">
                  <strong className="text-[var(--color-ink)]">{holders.get(r.role) ?? 0}</strong> {holders.get(r.role) === 1 ? 'person' : 'people'}
                </p>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Invite someone" description="They get an email with a one-time link.">
          <InviteForm roles={ROLE_CATALOGUE} />
        </Panel>
      </div>

      <section className="mt-6">
        <Panel
          title="Invitations"
          description={open.length === 0 ? 'No invitations are waiting.' : `${open.length} waiting. Links last 7 days and work once.`}
          bodyClassName="p-0"
        >
          {invites.length === 0 ? (
            <p className="p-4 text-[var(--color-ink-muted)]">Nobody has been invited yet. Use the form to invite the first person.</p>
          ) : (
            <Table
              label="Invitations"
              rows={invites}
              rowKey={(i) => i.id}
              columns={[
                { header: 'Person', cell: (i) => <span className="[overflow-wrap:anywhere] font-medium">{i.email}</span> },
                { header: 'Role', cell: (i) => roleLabel(i.staffRole) },
                {
                  header: 'Status',
                  cell: (i) => (
                    <Tag tone={STATE_TONE[i.state].tone}>{STATE_TONE[i.state].label}</Tag>
                  ),
                },
                { header: 'Invited by', cell: (i) => <span className="[overflow-wrap:anywhere] text-[var(--color-ink-soft)]">{i.invitedByEmail}</span> },
                { header: 'Sent', cell: (i) => formatDate(i.lastSentAt) },
                { header: 'Expires', cell: (i) => (i.state === 'pending' || i.state === 'expired' ? formatDate(i.expiresAt) : <span className="text-[var(--color-ink-muted)]">—</span>) },
                { header: 'Actions', cell: (i) => (i.state === 'pending' || i.state === 'expired' ? <InviteActions id={i.id} email={i.email} /> : null) },
              ]}
              renderCard={(i) => (
                <div className="flex flex-col gap-2">
                  <p className="font-semibold [overflow-wrap:anywhere]">{i.email}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                    {roleLabel(i.staffRole)} · <Tag tone={STATE_TONE[i.state].tone}>{STATE_TONE[i.state].label}</Tag>
                  </p>
                  <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">Sent {formatDate(i.lastSentAt)} by {i.invitedByEmail}</p>
                  {(i.state === 'pending' || i.state === 'expired') && <InviteActions id={i.id} email={i.email} />}
                </div>
              )}
            />
          )}
        </Panel>
      </section>

      <section className="mt-6">
        <Panel title="Current team" description="Everyone who holds a staff role. Change a role or remove access from All accounts." bodyClassName="p-0">
          {staff.length === 0 ? (
            <EmptyState size="compact" headingLevel="h3" heading="No staff accounts yet" body="Invite someone from the invitations panel and give them a role. They appear here once they accept." className="m-4" />
          ) : (
            <Table
              label="Staff"
              rows={staff}
              rowKey={(p) => p.id}
              columns={[
                {
                  header: 'Person',
                  cell: (p) => (
                    <div className="flex items-center gap-3">
                      <Avatar name={p.name ?? p.email} size="xs" />
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <p className="font-medium">{p.name ?? '(no name)'}</p>
                        <p className="text-[var(--color-ink-muted)]">{p.email}</p>
                      </div>
                    </div>
                  ),
                },
                { header: 'Role', cell: (p) => <Tag tone="signal">{roleLabel(p.staffRole)}</Tag> },
                {
                  header: 'Second step',
                  cell: (p) => (
                    <span className="inline-flex items-center gap-2">
                      <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${p.mfaOn ? TONE_FILL.positive : TONE_FILL.caution}`} />
                      {p.mfaOn ? 'Set up' : 'Not set up yet'}
                    </span>
                  ),
                },
                { header: 'Status', cell: (p) => (p.isActive ? 'Active' : <Tag tone="critical">Deactivated</Tag>) },
              ]}
              renderCard={(p) => (
                <div className="flex flex-col gap-1">
                  <p className="font-semibold [overflow-wrap:anywhere]">{p.name ?? p.email}</p>
                  <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                    {roleLabel(p.staffRole)} · {p.mfaOn ? 'Second step set up' : 'Second step not set up'}
                    {p.isActive ? '' : ' · Deactivated'}
                  </p>
                </div>
              )}
            />
          )}
        </Panel>
      </section>
    </div>
  )
}
