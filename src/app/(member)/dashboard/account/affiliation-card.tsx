'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Heading } from '@/components/ui'
import { formRequest } from '@/lib/form-request'
import { AFFILIATION_LABELS, type Affiliation } from '@/lib/affiliation'

/**
 * Whether KNEST counts this account as part of KIIT (PM-10). A verified kiit.ac.in address is recorded
 * automatically; anyone else can say so themselves, and the team can confirm or correct it. It never blocks
 * anything: it only lets the team report on KIIT members and decide who a feature is for.
 */
export function AffiliationCard({ initial }: { initial: Affiliation }) {
  const router = useRouter()
  const [affiliation, setAffiliation] = useState<Affiliation>(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function declare() {
    setPending(true)
    setError(null)
    const res = await formRequest('/api/profile/affiliation', { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data?.error ?? 'That did not save. Try again.')
      setPending(false)
      return
    }
    setAffiliation(data.affiliation)
    setPending(false)
    router.refresh()
  }

  return (
    <section aria-labelledby="affiliation-heading" className="mt-14 border-t border-[var(--color-line)] pt-10">
      <Heading as="h2" size="heading" id="affiliation-heading">
        KIIT affiliation
      </Heading>
      <p className="mt-1 max-w-[60ch] text-sm text-[var(--color-ink-soft)]">
        {affiliation === 'kiit_verified'
          ? 'Your KIIT e-mail address is verified, so KNEST counts you as part of KIIT.'
          : affiliation === 'self_declared'
            ? 'You told us you study or work at KIIT. The team can confirm it. Signing in with a verified KIIT e-mail address makes it automatic.'
            : 'If you study or work at KIIT, say so. It never limits what you can do; it helps the team report on KIIT members and decide who a feature is for.'}
      </p>
      <p className="mt-3 text-sm">
        <span className="text-[var(--color-ink-muted)]">Current: </span>
        <strong className="text-[var(--color-ink)]">{AFFILIATION_LABELS[affiliation]}</strong>
      </p>
      {affiliation === 'external' && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={declare} loading={pending}>
            I study or work at KIIT
          </Button>
        </div>
      )}
      <p role="status" aria-live="polite" className="mt-2 text-sm text-[var(--color-critical)]">
        {error}
      </p>
    </section>
  )
}
