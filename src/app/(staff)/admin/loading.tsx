import { Skeleton } from '@/components/ui'

/** Every admin page is dynamic; without this, navigating between them shows nothing while data loads. */
export default function Loading() {
  return (
    <div className="overflow-hidden" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-48 max-w-full" />
      <Skeleton className="mt-6 h-[var(--control-height-lg)] w-full max-w-xs" />
      <Skeleton className="mt-8 h-64 w-full" />
    </div>
  )
}
