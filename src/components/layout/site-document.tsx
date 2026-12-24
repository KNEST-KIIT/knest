import type { Metadata } from 'next'
import { displayFont, textFont } from '@/styles/fonts'
import { siteUrl as getSiteUrl } from '@/lib/site-url'
import { SOCIAL_IMAGE } from '@/lib/seo'
import '@/styles/globals.css'
import { MotionProvider } from '@/components/motion-provider'

const siteUrl = getSiteUrl()

export const metadata: Metadata = {
  title: { default: 'KNEST', template: '%s — KNEST' },
  description:
    "KNEST is KIIT's innovation and entrepreneurship ecosystem: programs, mentors, workspace and community for students building things — at every stage, including the stage where you have nothing but a question.",
  metadataBase: new URL(siteUrl),
  // The card image comes from src/app/opengraph-image.tsx; pages with their own override it.
  openGraph: { siteName: 'KNEST', type: 'website', locale: 'en_IN', images: [SOCIAL_IMAGE] },
  twitter: { card: 'summary_large_image', images: [SOCIAL_IMAGE.url] },
  icons: {
    icon: '/images/knest_icon.png',
    shortcut: '/images/knest_icon.png',
    apple: '/images/knest_icon.png',
  },
}

/**
 * For sign-in, member and staff screens: never indexed or followed, whatever robots.txt says. Today the whole site
 * sends noindex until SITE_INDEXING=on; once that is lifted, robots.txt alone would not keep these out of results.
 */
export const privateMetadata: Metadata = { ...metadata, robots: { index: false, follow: false, nocache: true } }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${displayFont.variable} ${textFont.variable}`}>
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  )
}
