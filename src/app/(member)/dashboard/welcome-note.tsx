'use client'

import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui'

const KEY = 'knest-welcome-dismissed'

/** Storage changes in this tab are handled by local state, so there is nothing to subscribe to. */
const subscribeNothing = () => () => {}

function alreadyDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Shown once, shortly after onboarding: where things are, in two sentences. It is quiet (no modal, no
 * animation) and remembers a dismissal in this browser. The server decides who is recent enough to see it.
 */
export function WelcomeNote({ firstName }: { firstName: string | null }) {
  const [open, setOpen] = useState(true)
  // The server render counts as "dismissed" (hidden), so first paint matches; the browser then decides.
  const dismissed = useSyncExternalStore(subscribeNothing, alreadyDismissed, () => true)
  if (!open || dismissed) return null
  return (
    <section aria-label="Welcome" className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-archive)] bg-[var(--color-archive-soft)] p-4">
      <p className="font-[family-name:var(--font-display)] text-[length:var(--text-heading)] text-[var(--color-ink)]">
        Welcome{firstName ? `, ${firstName}` : ''}.
      </p>
      <p className="mt-1 max-w-[60ch] text-[var(--color-ink-soft)]">
        Your profile is set up. Start with the card below: it is the one thing that moves you forward. Your applications, events and library are in the menu.
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() => {
          try {
            window.localStorage.setItem(KEY, '1')
          } catch {
            /* A blocked store only means the note comes back next time. */
          }
          setOpen(false)
        }}
      >
        Got it
      </Button>
    </section>
  )
}
