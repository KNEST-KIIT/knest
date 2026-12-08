import { Section, Skeleton } from '@/components/ui'

export default function Loading() {
  return (
    <Section>
      <Skeleton className="h-8 w-1/2 max-w-52.5" />
      <Skeleton className="mt-6 h-64 w-full" />
    </Section>
  )
}
