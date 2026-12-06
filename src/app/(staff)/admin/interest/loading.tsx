import { Skeleton } from '@/components/ui'

export default function Loading() {
  return (
    <div className="overflow-hidden" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-64 max-w-full" />
      <Skeleton className="mt-8 h-40 w-full" />
      <Skeleton className="mt-4 h-40 w-full" />
    </div>
  )
}
