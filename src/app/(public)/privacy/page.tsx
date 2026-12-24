import type { Metadata } from 'next'
import { PolicyDocument } from '@/components/content/policy-document'
import { buildPageMetadata } from '@/lib/seo'

export const metadata: Metadata = buildPageMetadata({
  title: 'Privacy policy',
  description: 'How KIITNEST collects, uses, retains and protects personal information, and how to contact the team about your data.',
  path: '/privacy',
})

export default function PrivacyPage() {
  return <PolicyDocument kind="privacy" />
}
