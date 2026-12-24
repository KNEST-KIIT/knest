import type { Metadata } from 'next'
import SiteDocument, { getBaseMetadata } from '@/components/layout/site-document'

export function generateMetadata(): Metadata {
  return { ...getBaseMetadata(), robots: { index: false, follow: false } }
}

export default SiteDocument
