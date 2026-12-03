import type { Metadata } from 'next'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { safeNext } from '@/lib/safe-next'
import { getSessionUser } from '@/server/auth/guards'
import { googleConfigured } from '@/server/auth/providers'
import { turnstileSiteKey } from '@/server/security/turnstile'
import { SignupForm } from './signup-form'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Start your journey' }

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // Someone already signed in has no use for the sign-up form.
  if (await getSessionUser()) redirect(safeNext((await searchParams).next ?? null) ?? '/dashboard')
  const googleEnabled = googleConfigured()
  return (
    <Suspense>
      <SignupForm googleEnabled={googleEnabled} turnstileSiteKey={turnstileSiteKey()} />
    </Suspense>
  )
}
