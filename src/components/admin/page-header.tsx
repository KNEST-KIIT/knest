import Link from 'next/link'
import { Heading } from '@/components/ui'
import { Icon } from '@/components/ui/icon'

export type Crumb = { label: string; href?: string }

/**
 * The top of every staff screen: where you are, what the screen is for, and its main actions. Breadcrumbs
 * appear on detail screens so the way back is always visible. Actions sit to the right on wide screens and
 * wrap under the title on phones.
 */
export function PageHeader({
  title,
  description,
  crumbs,
  actions,
  meta,
}: {
  title: string
  description?: React.ReactNode
  crumbs?: Crumb[]
  actions?: React.ReactNode
  /** Small facts beside the title, such as a count or a last-updated time. */
  meta?: React.ReactNode
}) {
  return (
    <header className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
            {crumbs.map((crumb, index) => (
              <li key={crumb.label} className="flex items-center gap-1">
                {index > 0 && <Icon name="chevron-right" className="size-[1rem]" />}
                {crumb.href ? (
                  <Link href={crumb.href} className="inline-flex min-h-[1.5rem] items-center hover:text-[var(--color-ink)] hover:underline">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page">{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Heading as="h1" size="page">
              {title}
            </Heading>
            {meta && <div className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{meta}</div>}
          </div>
          {description && <p className="mt-1 max-w-[65ch] text-[var(--color-ink-soft)]">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
