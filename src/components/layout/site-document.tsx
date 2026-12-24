import type { Metadata } from 'next'
import { displayFont, textFont } from '@/styles/fonts'
import { siteUrl as getSiteUrl } from '@/lib/site-url'
import '@/styles/globals.css'

export function getBaseMetadata(): Metadata {
  return {
    title: { default: 'KNEST', template: '%s — KNEST' },
    description:
      "KNEST is KIIT's innovation and entrepreneurship ecosystem: programs, mentors, workspace and community for students building things — at every stage, including the stage where you have nothing but a question.",
    metadataBase: new URL(getSiteUrl()),
    // The card image comes from src/app/opengraph-image.tsx; pages with their own override it.
    openGraph: { siteName: 'KNEST', type: 'website', locale: 'en_IN' },
    twitter: { card: 'summary_large_image' },
    icons: {
      icon: '/images/knest_icon.png',
      shortcut: '/images/knest_icon.png',
      apple: '/images/knest_icon.png',
    },
  }
}

export const metadata: Metadata = getBaseMetadata()

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${displayFont.variable} ${textFont.variable}`}>
      <body>{children}</body>
    </html>
  )
}
