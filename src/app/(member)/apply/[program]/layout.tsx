import { HomeLink } from '@/components/layout/home-link'
import { SkipLink } from '@/components/layout/skip-link'
import { requireUser } from '@/server/auth/guards'

/**
 * A minimal focused shell, not the full site nav — same reasoning as
 * onboarding (UX_WIREFRAMES.md §6/§9): a task this specific shouldn't offer
 * a dozen ways to wander off before finishing it.
 */
export default async function ApplyLayout({ children, params }: { children: React.ReactNode; params: Promise<{ program: string }> }) {
  // The layout runs before the page, so it must carry the destination too or sign-in forgets it. The route
  // parameter is the source of truth: a request header can be absent (N8).
  const { program } = await params
  await requireUser(`/apply/${encodeURIComponent(program)}`)

  return (
    <>
      <SkipLink />
      <div className="min-h-dvh bg-[var(--color-paper)]">
        <header className="border-b border-[var(--color-line)] px-6 py-4">
          <HomeLink className="font-[family-name:var(--font-display)] text-base uppercase tracking-[0.12em]">
            KNEST
          </HomeLink>
        </header>
        <main id="main" className="mx-auto w-full max-w-90 px-6 pb-32 pt-10 md:pb-16">
          {children}
        </main>
      </div>
    </>
  )
}
