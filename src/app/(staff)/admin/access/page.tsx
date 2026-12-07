import type { Metadata } from 'next'
import { PageHeader, Panel, Tabs } from '@/components/admin'
import { listLevels, listRooms } from '@/server/access/service'
import { requireAdminArea } from '@/server/auth/guards'
import { AddLevel, LevelCard } from './levels-manager'
import { accessTabs } from './tabs'

export const metadata: Metadata = { title: 'Access types — Admin' }
export const dynamic = 'force-dynamic'

export default async function AccessTypesPage() {
  await requireAdminArea('access')
  const [levels, rooms] = await Promise.all([listLevels(), listRooms()])
  const activeRooms = rooms.filter((r) => r.isActive).map((r) => ({ id: r.id, name: r.name }))

  return (
    <div>
      <PageHeader title="Room access" description="Create the rooms, group them into access types, and give each student the type that fits. You decide what exists." />
      <Tabs label="Room access" current="/admin/access" items={accessTabs({ types: levels.length, rooms: rooms.length })} />

      {rooms.length === 0 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>Start with rooms.</strong> Add the rooms and equipment students may use on the Rooms tab, then come back to group them into access types.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {levels.length === 0 ? (
            <Panel title="No access types yet">
              <p className="text-[var(--color-ink-muted)]">An access type is a named set of rooms, such as &ldquo;Visitor&rdquo; or &ldquo;Full workshop&rdquo;. Create the first one with the form.</p>
            </Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {levels.map((level) => (
                <LevelCard key={level.id} level={level} rooms={activeRooms} />
              ))}
            </div>
          )}
        </div>
        <Panel title="New access type" description="A name and the rooms it opens.">
          <AddLevel rooms={activeRooms} />
        </Panel>
      </div>
    </div>
  )
}
