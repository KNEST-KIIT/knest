'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { formRequest } from '@/lib/form-request'

/** The accepted applicant's one clear next step: opt in to the founder view. Never applied silently. */
export function FounderSwitch({ applicationId, programTitle }: { applicationId: string; programTitle: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function choose() {
    setPending(true)
    setError(null)
    const res = await formRequest(`/api/applications/${applicationId}/founder`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error ?? 'That did not save. Try again.')
      setPending(false)
      return
    }
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-6">
      <h3 className="text-[length:var(--text-heading)] font-semibold">You are in {programTitle}. Switch to the founder view?</h3>
      <p className="mt-2 max-w-prose text-[var(--color-ink-soft)]">Your dashboard will show founder tools instead of the student starting points. You can change your role again from your account page.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <Button type="button" onClick={choose} loading={pending}>
          Switch to the founder view
        </Button>
        <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Not now? Nothing changes until you choose.</span>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-[var(--color-critical)]">
          {error}
        </p>
      )}
    </div>
  )
}
