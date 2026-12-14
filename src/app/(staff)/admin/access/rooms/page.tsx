import type { Metadata } from 'next'
import { PageHeader, Panel, Tabs } from '@/components/admin'
import { EmptyState, Table } from '@/components/ui'
import { listLevels, listRooms } from '@/server/access/service'
import { requireAdminArea } from '@/server/auth/guards'
import { AddRoom, RoomRowControls } from '../rooms-manager'
import { accessTabs } from '../tabs'

export const metadata: Metadata = { title: 'Room spaces — Admin' }
export const dynamic = 'force-dynamic'

export default async function RoomsPage() {
  await requireAdminArea('access')
  const [rooms, levels] = await Promise.all([listRooms(), listLevels()])

  return (
    <div>
      <PageHeader title="Incubation rooms" description="The physical places and equipment an incubation room can open. Switching a space off hides it from new rooms; it is never deleted." />
      <Tabs label="Incubation rooms" current="/admin/access/rooms" items={accessTabs({ types: levels.length, rooms: rooms.length })} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Room spaces" description={rooms.length === 0 ? 'None yet.' : `${rooms.filter((r) => r.isActive).length} on, ${rooms.filter((r) => !r.isActive).length} off.`} className="lg:col-span-2" bodyClassName="p-0">
          {rooms.length === 0 ? (
            <EmptyState size="compact" headingLevel="h3" heading="No spaces yet" body="A space is a room or area that access can open. Add the first one with the form beside this list." className="m-4" />
          ) : (
            <Table
              label="Room spaces"
              rows={rooms}
              rowKey={(r) => r.id}
              columns={[
                {
                  header: 'Space',
                  cell: (r) => (
                    <div className={`min-w-[12rem] max-w-[22rem] [overflow-wrap:anywhere] ${r.isActive ? '' : 'text-[var(--color-ink-muted)]'}`}>
                      <p className="font-semibold">{r.name}</p>
                      {r.description && <p className="text-[var(--color-ink-soft)]">{r.description}</p>}
                    </div>
                  ),
                },
                { header: 'In incubation rooms', cell: (r) => <span className="tabular-nums">{r.typeCount}</span> },
                { header: 'Actions', cell: (r) => <RoomRowControls key={`${r.id}-${r.name}-${r.isActive}`} room={r} /> },
              ]}
              renderCard={(r) => (
                <div className="flex flex-col gap-2">
                  <div className={`[overflow-wrap:anywhere] ${r.isActive ? '' : 'text-[var(--color-ink-muted)]'}`}>
                    <p className="font-semibold">{r.name}</p>
                    {r.description && <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{r.description}</p>}
                    <p className="text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">In {r.typeCount} incubation {r.typeCount === 1 ? 'room' : 'rooms'}</p>
                  </div>
                  <RoomRowControls key={`${r.id}-${r.name}-${r.isActive}`} room={r} />
                </div>
              )}
            />
          )}
        </Panel>
        <Panel title="Add a space" description="A name, and a line to describe it.">
          <AddRoom />
        </Panel>
      </div>
    </div>
  )
}
