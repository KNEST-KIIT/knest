import { Section, Skeleton } from '@/components/ui'

export default function Loading() {
  return (
    <Section>
      <Skeleton className="h-6 w-32" />
      <Skeleton className="mt-4 h-12 w-3/4 max-w-70" />
      <Skeleton className="mt-4 h-5 w-1/2 max-w-50" />
      <div className="mt-8 flex flex-wrap gap-3">
        <Skeleton className="h-[2.75rem] w-[8rem]" />
        <Skeleton className="h-[2.75rem] w-[8rem]" />
        <Skeleton className="h-[2.75rem] w-[8rem]" />
      </div>
      <Skeleton className="mt-8 h-64 w-full" />
    </Section>
  )
}
