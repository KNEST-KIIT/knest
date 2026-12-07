import type { Metadata } from 'next'
import { PageHeader, Panel, Tabs } from '@/components/admin'
import { Tag } from '@/components/ui'
import { requireAdminArea } from '@/server/auth/guards'
import { ACCESS_LEVELS, STUDENT_ACCESS_CONFIGURED } from '@/server/members/student-access'
import { memberTabs } from '../tabs'

export const metadata: Metadata = { title: 'Student access — Admin' }
export const dynamic = 'force-dynamic'

export default async function StudentAccessPage() {
  await requireAdminArea('users')

  return (
    <div>
      <PageHeader title="People and access" description="Which rooms and equipment a student may use, by level." />
      <Tabs label="People and access" current="/admin/members/access" items={memberTabs()} />

      {!STUDENT_ACCESS_CONFIGURED && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>Not set up yet.</strong> The four levels below are placeholders. Once the list of rooms and what each level opens is added, you will assign a level to each student from here, and every change will be recorded in the audit trail.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ACCESS_LEVELS.map((level) => (
          <Panel key={level.level} title={level.level} description={level.label} action={<Tag tone="neutral">{STUDENT_ACCESS_CONFIGURED ? 'Active' : 'Placeholder'}</Tag>}>
            <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{level.summary}</p>
            <p className="mt-3 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Rooms</p>
            {level.rooms.length === 0 ? (
              <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">None added yet.</p>
            ) : (
              <ul className="mt-1 flex flex-wrap gap-1">
                {level.rooms.map((room) => (
                  <li key={room} className="rounded-full bg-[var(--color-paper-soft)] px-2 py-0.5 text-[length:var(--text-micro)]">
                    {room}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
      </div>

      <Panel title="How it will work" className="mt-6">
        <ol className="list-decimal space-y-1 pl-5 text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
          <li>You define each level: what it is for and which rooms it opens.</li>
          <li>A student starts at the lowest level, or at the level you set for their batch.</li>
          <li>A staff member raises or lowers a student&rsquo;s level with a reason, which is recorded in the audit trail.</li>
          <li>Lab booking and room check-in read the level, so a student only sees and books what they are cleared for.</li>
        </ol>
      </Panel>
    </div>
  )
}
