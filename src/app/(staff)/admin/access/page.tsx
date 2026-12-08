import type { Metadata } from 'next'
import { PageHeader, Panel, Tabs } from '@/components/admin'
import { listLevels, listRooms } from '@/server/access/service'
import { requireAdminArea } from '@/server/auth/guards'
import { AddLevel, LevelCard } from './levels-manager'
import { accessTabs } from './tabs'

export const metadata: Metadata = { title: 'Incubation rooms — Admin' }
export const dynamic = 'force-dynamic'

export default async function AccessTypesPage() {
  await requireAdminArea('access')
  const [levels, rooms] = await Promise.all([listLevels(), listRooms()])
  const activeRooms = rooms.filter((r) => r.isActive).map((r) => ({ id: r.id, name: r.name }))

  return (
    <div>
      <PageHeader title="Incubation rooms" description="Create the rooms students move through, write each one’s perks, and place every student in the room that fits. You decide what exists." />
      <Tabs label="Incubation rooms" current="/admin/access" items={accessTabs({ types: levels.length, rooms: rooms.length })} />

      {rooms.length === 0 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>Spaces are optional.</strong> Add the physical places and equipment on the Spaces tab if a room should open them. A room can also be perks only.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {levels.length === 0 ? (
            <Panel title="No incubation rooms yet">
              <p className="text-[var(--color-ink-muted)]">An incubation room is a stage with perks, such as &ldquo;Ideation&rdquo; or &ldquo;Liftoff&rdquo;. Create the first one with the form.</p>
            </Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {levels.map((level) => (
                <LevelCard key={level.id} level={level} rooms={activeRooms} />
              ))}
            </div>
          )}
        </div>
        <Panel title="New incubation room" description="A name, its perks and the spaces it opens.">
          <AddLevel rooms={activeRooms} />
        </Panel>
      </div>
    </div>
  )
}
