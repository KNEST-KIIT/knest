import { Section, Skeleton, SkeletonGrid } from '@/components/ui'

export default function Loading() {
  return (
    <Section>
      <Skeleton className="h-10 w-2/3 max-w-62.5" />
      <Skeleton className="mt-4 h-5 w-1/2 max-w-50" />
      <div className="mt-10">
        <SkeletonGrid />
      </div>
    </Section>
  )
}
