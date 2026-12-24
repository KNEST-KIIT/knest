import type { Metadata } from 'next'
import { PolicyDocument } from '@/components/content/policy-document'
import { buildPageMetadata } from '@/lib/seo'

export const metadata: Metadata = buildPageMetadata({
  title: 'Terms and conditions',
  description: 'KIITNEST Terms and Conditions governing access to and use of KIITNEST, accounts, applications, mentorship, bookings, and intellectual property.',
  path: '/terms',
})

export default function TermsPage() {
  return <PolicyDocument kind="terms" />
}
