import { describe, expect, it, vi } from 'vitest'
import { loadRosterEntries, resolveIdentity } from './session'
import { MemoryDeviceStore, type ResilientDeviceStore } from './store'

const NOW = Date.parse('2026-10-20T10:00:00Z')
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))
const offline = (() => Promise.reject(new TypeError('network'))) as unknown as typeof fetch

const shared = new MemoryDeviceStore()
vi.mock('./store', async (importOriginal) => {
  const real = await importOriginal<typeof import('./store')>()
  return { ...real, openDeviceStore: () => ({ store: shared as unknown as ResilientDeviceStore, persistent: true }) }
})

describe('signing out on a shared lab device', () => {
  it('forgets who the device was working for, so the next person is not greeted as the last one while offline', async () => {
    const { wipeLabDeviceCaches } = await import('./wipe')
    await resolveIdentity(shared, (() => json({ userId: 'u1', name: 'Asha', isStaff: true })) as unknown as typeof fetch, NOW)
    await loadRosterEntries(shared, 'u1', (() => json({ entries: [{ bookingId: 'b1' }] })) as unknown as typeof fetch, NOW)
    // Before sign-out the device would keep serving Asha while offline.
    expect((await resolveIdentity(shared, offline, NOW + 1000)).identity?.userId).toBe('u1')

    await wipeLabDeviceCaches()

    // After it, an offline device knows nobody and holds no roster.
    expect((await resolveIdentity(shared, offline, NOW + 2000)).identity).toBeNull()
    expect((await loadRosterEntries(shared, 'u1', offline, NOW + 2000)).entries).toEqual([])
  })
})
