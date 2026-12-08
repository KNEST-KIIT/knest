import { Section, Skeleton } from '@/components/ui'

export default function Loading() {
  return (
    <Section>
      <Skeleton className="h-10 w-2/3 max-w-52.5" />
      <Skeleton className="mt-4 h-5 w-1/2 max-w-60" />
      <Skeleton className="mt-8 h-48 w-full max-w-70" />
    </Section>
  )
}
