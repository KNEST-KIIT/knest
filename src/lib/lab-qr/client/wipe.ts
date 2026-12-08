import { openDeviceStore } from './store'
import { wipeRoster } from './roster-cache'
import { IDENTITY_KEY } from './session'

/**
 * Called on log out: removes the cached roster, the remembered identity and any Cache Storage the lab service worker made.
 * Without the identity, a shared device that is offline when the next person opens it would greet them as the last one.
 * The outbox is left alone on purpose: unsent scan events belong to the person who signed them and
 * are sent when they next sign in; deleting them would silently lose attendance records (T6).
 */
export async function wipeLabDeviceCaches(): Promise<void> {
  try {
    const { store } = openDeviceStore()
    await wipeRoster(store)
    await store.delete('meta', IDENTITY_KEY)
  } catch {
    // storage unavailable: nothing to wipe
  }
  try {
    if (typeof caches !== 'undefined') for (const name of await caches.keys()) if (name.startsWith('knest-lab-')) await caches.delete(name)
  } catch {
    // ignore
  }
  try {
    const reg = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/lab-device') : undefined
    reg?.active?.postMessage({ type: 'wipe' })
  } catch {
    // ignore
  }
}
