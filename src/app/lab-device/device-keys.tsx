'use client'

import { useCallback, useEffect, useState } from 'react'
import { buttonClass, cardClass, Notice } from './parts'

type DeviceKeySummary = {
  id: string
  label: string
  createdAt: string
  revokedAt: string | null
}

/** Lists the signed-in person's registered attendance keys and lets them revoke stale devices (e.g. at the 5-device cap). */
export function DeviceKeysSection({
  currentKeyId,
  online,
  onRevoked,
}: {
  currentKeyId?: string | null
  online: boolean
  onRevoked?: () => void
}) {
  const [keys, setKeys] = useState<DeviceKeySummary[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!online) return
    try {
      const res = await fetch('/api/lab-attendance/keys', { credentials: 'same-origin', cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as { keys?: DeviceKeySummary[] }
      setError(null)
      setKeys((data.keys ?? []).filter((k) => !k.revokedAt))
    } catch {
      setError('Could not load your registered devices right now.')
    }
  }, [online])

  useEffect(() => {
    if (!online) return
    let active = true
    fetch('/api/lab-attendance/keys', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (res) => {
        if (!active || !res.ok) return
        const data = (await res.json()) as { keys?: DeviceKeySummary[] }
        if (!active) return
        setError(null)
        setKeys((data.keys ?? []).filter((k) => !k.revokedAt))
      })
      .catch(() => {
        if (active) setError('Could not load your registered devices right now.')
      })
    return () => {
      active = false
    }
  }, [online])

  async function revoke(id: string) {
    setBusyId(id)
    setError(null)
    try {
      const res = await fetch(`/api/lab-attendance/keys/${id}/revoke`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Revoked from device screen' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data?.error === 'string' ? data.error : 'Could not revoke that device.')
        return
      }
      await load()
      onRevoked?.()
    } catch {
      setError('Could not reach the server to revoke that device.')
    } finally {
      setBusyId(null)
    }
  }

  if (!online || keys === null || keys.length === 0) return null

  return (
    <section aria-label="Registered devices" className={`${cardClass} space-y-3`}>
      <div>
        <h3 className="text-[length:var(--text-body)] font-semibold text-[var(--color-ink)]">
          Registered devices ({keys.length})
        </h3>
        <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
          Up to 5 browsers or phones can hold active keys. Revoke an old device to free a slot.
        </p>
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <ul className="divide-y divide-[var(--color-line)] text-[length:var(--text-small)]">
        {keys.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
            <span className="min-w-0">
              <strong className="font-medium text-[var(--color-ink)]">
                {k.label || 'Unnamed browser'}
              </strong>
              {currentKeyId === k.id && ' (this device)'}
              <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
                Added {new Date(k.createdAt).toLocaleDateString()}
              </span>
            </span>
            <button
              type="button"
              className={buttonClass}
              disabled={busyId !== null}
              aria-busy={busyId === k.id}
              onClick={() => void revoke(k.id)}
            >
              {busyId === k.id ? 'Revoking' : 'Revoke'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
