import Link from 'next/link'
import Image from 'next/image'
import { SkipLink } from '@/components/layout/skip-link'
import { Logo } from '@/components/ui'
import type { Metadata } from 'next'
import SiteDocument, { getBaseMetadata } from '@/components/layout/site-document'

export function generateMetadata(): Metadata {
  return { ...getBaseMetadata(), robots: { index: false, follow: false } }
}

/**
 * The sign-in, sign-up and recovery screens: the form on the left, a framed photograph on the right.
 * The left column is brand at the top, the form centred in what is left, and a legal line at the bottom,
 * so each screen fits one viewport on a laptop with nothing to scroll.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteDocument>
      <SkipLink />
      <main id="main" className="grid min-h-dvh bg-[var(--color-paper)] lg:grid-cols-2">
        <div className="relative flex min-w-0 flex-col px-3 py-2 sm:px-5 lg:px-8 xl:px-10">
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
            <header className="flex items-center">
              <Link
                href="/"
                aria-label="Back to site"
                title="Back to site"
                className="group mr-2 flex size-[var(--control-height-lg)] shrink-0 items-center justify-center rounded-full border border-[var(--color-line-strong)] bg-[var(--color-paper-raised)] text-[var(--color-ink)] transition-colors duration-200 hover:border-[var(--color-ink-muted)] hover:bg-[var(--color-paper-soft)]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-signal)] motion-reduce:transition-none xl:absolute xl:left-10 xl:top-[1.125rem] xl:mr-0 xl:size-[var(--control-height-lg)]"
              >
                <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-[1rem] transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none">
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
              </Link>
              <Link
                href="/"
                aria-label="KNEST home"
                className="-ml-1 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-signal)]"
              >
                <Logo size="md" />
              </Link>
            </header>

            <div className="relative z-10 my-auto w-full py-1">
              {children}
            </div>

            <footer className="flex items-center gap-3 text-[length:var(--text-micro)] text-[var(--color-ink-muted)] [@media(max-height:700px)]:hidden">
              <span>KIIT University</span>
              <Link href="/privacy" className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">Privacy</Link>
              <Link href="/terms" className="underline-offset-4 hover:text-[var(--color-signal)] hover:underline">Terms</Link>
            </footer>
          </div>
        </div>

        {/* The photograph sits in a rounded frame with a margin, so it reads as a picture and not a wall. */}
        <div className="hidden p-2 lg:block">
          <div className="relative size-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-ink)]">
            <Image
              className="absolute inset-0 size-full object-cover object-[55%_50%]"
              src="/auth-cover.jpg"
              alt=""
              width={1024}
              height={1024}
              sizes="50vw"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--color-ink)] via-[var(--color-ink)]/25 to-transparent" />
            <div className="absolute inset-x-6 bottom-6 z-10 max-w-lg text-white">
              <span aria-hidden className="mb-3 block h-0.5 w-8 bg-[var(--color-signal)]" />
              <p className="font-[family-name:var(--font-display)] text-3xl font-semibold leading-tight">
                What if you actually built it?
              </p>
              <p className="mt-2 text-sm leading-relaxed text-white/80">
                Structured support from first prototype to funded venture.
              </p>
            </div>
          </div>
        </div>
      </main>
    </SiteDocument>
  )
}
