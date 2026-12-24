'use client'

import { formRequest } from '@/lib/form-request'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

export function MarkHandled({ id }: { id: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function mark() {
    if (pending) return
    setPending(true)
    setError(null)
    const res = await formRequest(`/api/admin/enquiries/${id}/handled`, { method: 'POST' }).catch(() => null)
    if (!res?.ok) {
      setError('That did not save. Try again.')
      setPending(false)
      return
    }
    router.refresh()
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" variant="secondary" size="sm" loading={pending} onClick={mark}>
        {pending ? 'Saving…' : 'Mark handled'}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-[var(--color-critical)]">
          {error}
        </span>
      )}
    </span>
  )
}
