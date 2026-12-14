'use client'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui'

export default function EventsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      heading="The event list did not load"
      body="Something went wrong reading events or their registrations. Nothing was changed. Try again, and tell the team if it keeps happening."
      size="compact"
      action={<Button onClick={reset}>Try again</Button>}
    />
  )
}
