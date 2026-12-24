import { Skeleton } from '@/components/ui'

export default function Loading() {
  return (
    <div className="overflow-hidden" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-48 max-w-full" />
      <Skeleton className="mt-8 h-64 w-full" />
    </div>
  )
}
