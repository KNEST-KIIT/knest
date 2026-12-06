'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { formRequest } from '@/lib/form-request'

/** One registrant's attendance. A toggle button (not a colour): the label says the state in words and aria-pressed carries it. */
export function AttendanceToggle({ registrationId, attended, who }: { registrationId: string; attended: boolean; who: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function toggle() {
    setPending(true)
    setError(null)
    const res = await formRequest(`/api/admin/events/registrations/${registrationId}/attendance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attended: !attended }),
    })
    const data = await res.json().catch(() => ({}))
    setPending(false)
    if (!res.ok) {
      setError(data.error ?? 'That did not save. Try again.')
      return
    }
    router.refresh()
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant={attended ? 'primary' : 'secondary'} aria-pressed={attended} aria-label={`${who}: ${attended ? 'attended' : 'not marked'}. Press to change.`} loading={pending} onClick={toggle}>
        {attended ? 'Attended' : 'Mark attended'}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </div>
  )
}
