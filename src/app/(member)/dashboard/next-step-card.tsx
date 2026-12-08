import Link from 'next/link'
import { Heading } from '@/components/ui'

/**
 * The single-action hero card (CONTENT_SPEC.md §5) — one visual shape reused
 * across dashboard variants for whichever item deserves the primary slot
 * (a student's recommended path, a founder's next milestone) rather than
 * three near-duplicate one-off cards.
 */
export function NextStepCard({
  eyebrow,
  heading,
  body,
  reason,
  actionLabel,
  actionHref,
  secondaryAction,
}: {
  eyebrow: string
  heading: string
  body: string
  reason?: string
  actionLabel: string
  actionHref: string
  secondaryAction?: { label: string; href: string }
}) {
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-ink)] p-4 md:p-6 text-[var(--color-paper)]">
      <div className="relative z-10">
        <p className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-white/20 bg-white/10 px-2.5 py-1 font-[family-name:var(--font-text)] text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.12em] text-[var(--color-paper)]">
          <span aria-hidden="true" className="size-[0.375rem] rounded-full bg-[var(--color-signal-on-ink)]" />
          {eyebrow}
        </p>

        <Heading as="h2" size="title" className="mt-4 max-w-2xl text-[var(--color-paper)]">
          {heading}
        </Heading>

        <p className="mt-3 max-w-[60ch] text-[length:var(--text-body)] leading-relaxed text-[var(--color-paper)]/85">
          {body}
        </p>

        {reason && (
          <div className="mt-4 max-w-xl rounded-[var(--radius-sm)] border border-white/15 bg-white/5 p-3">
            <p className="text-[length:var(--text-small)] text-[var(--color-paper)]/80">
              <strong className="text-[var(--color-paper)]">Why this step:</strong> {reason}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href={actionHref}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-paper-raised)] px-5 py-2.5 text-center text-[length:var(--text-small)] font-semibold text-[var(--color-ink)] hover:bg-[var(--color-paper-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal-on-ink)] transition-colors duration-200 motion-reduce:transition-none"
          >
            {actionLabel}
          </Link>
          {secondaryAction && (
            <Link
              href={secondaryAction.href}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--radius-md)] border border-white/40 px-5 py-2.5 text-center text-[length:var(--text-small)] font-medium text-[var(--color-paper)] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-signal-on-ink)] transition-colors duration-200 motion-reduce:transition-none"
            >
              {secondaryAction.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
