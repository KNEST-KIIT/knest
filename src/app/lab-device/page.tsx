import type { Metadata, Viewport } from 'next'
import { notFound } from 'next/navigation'
import { BackLink, Heading } from '@/components/ui'
import { getSessionUser } from '@/server/auth/guards'
import { isLabAttendanceQrEnabled } from '@/server/features'
import { DeviceApp } from './device-app'

/**
 * The lab attendance app shell. Deliberately public and free of personal data so the service worker
 * can keep a copy for offline use: whoever opens it without a session sees only a sign-in prompt.
 * Rendered per request so the feature flag is read at runtime, not frozen at build.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Lab attendance',
  manifest: '/manifest.webmanifest',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'KNEST Lab', statusBarStyle: 'default' },
  icons: { apple: '/icons/icon-192.png' },
}

// The browser chrome colour must be a literal; it is the brand ink (tokens.css --color-ink), same as the manifest.
export const viewport: Viewport = { themeColor: '#0d1321', width: 'device-width', initialScale: 1 } // ds-allow-hardcode

export default async function LabDevicePage() {
  if (!isLabAttendanceQrEnabled()) notFound()
  const user = await getSessionUser()
  return (
    <main id="main" className="mx-auto max-w-xl space-y-6 px-4 py-6">
      {user && <BackLink href="/dashboard">Back to dashboard</BackLink>}
      <Heading as="h1" size="page">
        Lab attendance
      </Heading>
      <p className="text-[var(--color-ink-soft)]">Show your pass at the lab desk, or scan students in. This screen keeps working without a connection.</p>
      <DeviceApp />
    </main>
  )
}
