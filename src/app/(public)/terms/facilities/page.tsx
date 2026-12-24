import type { Metadata } from 'next'
import { PolicyDocument } from '@/components/content/policy-document'
import { buildPageMetadata } from '@/lib/seo'

export const metadata: Metadata = buildPageMetadata({
  title: 'Mentorship and facility terms',
  description: 'KIITNEST service rules for mentoring, facility bookings, attendance, events and communications.',
  path: '/terms/facilities',
})

export default function FacilityTermsPage() {
  return <PolicyDocument kind="facilityTerms" />
}
