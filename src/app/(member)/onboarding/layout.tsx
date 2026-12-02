import { SkipLink } from '@/components/layout/skip-link'
import { requireUser } from '@/server/auth/guards'

/**
 * No global nav (UX_WIREFRAMES.md section 6): this flow has exactly one exit, and a nav bar only invites
 * leaving before reaching it. The frame (frame.tsx) draws the wordmark, the progress rail and the main
 * landmark, so this layout only guards the route and supplies the skip link.
 */
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await requireUser('/onboarding')

  return (
    <>
      <SkipLink />
      <div className="min-h-dvh bg-[var(--color-paper)]">{children}</div>
    </>
  )
}
