'use client'

import { RouteError } from '@/components/errors/route-error'

/** Inside the admin layout, so the navigation survives a failed page. */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError reset={reset} />
}
