import type { Metadata } from 'next'
import { PolicyDocument } from '@/components/content/policy-document'
import { buildPageMetadata } from '@/lib/seo'

export const metadata: Metadata = buildPageMetadata({
  title: 'Disclaimer and third-party content policy',
  description: 'KIITNEST information disclaimers, content permissions, external links and reporting procedures.',
  path: '/disclaimer',
})

export default function DisclaimerPage() {
  return <PolicyDocument kind="disclaimer" />
}
