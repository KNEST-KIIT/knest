'use client'

import { useEffect, useRef } from 'react'
import { ButtonLink, Heading } from '@/components/ui'
import { Button } from '@/components/ui/button'

/**
 * The shared body for every route-segment error.tsx, rendering CONTENT_SPEC.md §9's 500 copy
 * and reporting non-PII digest telemetry once per boundary trigger.
 */
export function RouteError({ error, reset }: { error?: Error & { digest?: string }; reset: () => void }) {
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    const payload = JSON.stringify({
      digest: error?.digest,
      pathname: typeof window !== 'undefined' ? window.location.pathname.slice(0, 200) : undefined,
      name: error?.name?.slice(0, 80),
    })
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon('/api/telemetry/error', new Blob([payload], { type: 'application/json' }))
      }
    } catch {
      // Telemetry failures never affect the recovery UI.
    }
  }, [error?.digest, error?.name])

  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-60 flex-col items-center justify-center px-6 text-center">
      <Heading as="h1" size="title">
        Something went wrong on our end.
      </Heading>
      <p className="mt-3 text-[var(--color-ink-soft)]">
        Not your fault. Please try again in a moment.
      </p>
      {error?.digest && (
        <p className="mt-2 font-mono text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-8 flex gap-4">
        <Button onClick={reset}>Try again</Button>
        <ButtonLink href="/" variant="secondary">
          Go home
        </ButtonLink>
      </div>
    </div>
  )
}
