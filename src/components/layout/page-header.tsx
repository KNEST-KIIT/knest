import Image from 'next/image'
import { Heading } from '@/components/ui'
import { cn } from '@/lib/cn'

export interface PageHeaderProps {
  kicker?: string
  title: string
  description: string
  imageSrc?: string
  imageAlt?: string
  /** 'contain' shows a diagram whole, in colour, instead of a cropped decorative photo. */
  imageFit?: 'cover' | 'contain'
  badgeText?: string
  className?: string
  children?: React.ReactNode
}

export function PageHeader({
  kicker,
  title,
  description,
  imageSrc,
  imageAlt = '',
  imageFit = 'cover',
  badgeText,
  className,
  children,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'relative w-full border-b border-[var(--color-line)] bg-[var(--color-paper)] overflow-hidden',
        className,
      )}
    >
      <div className="mx-auto flex flex-col lg:flex-row w-full max-w-160">
        {/* Left Editorial Text */}
        <div className="flex-1 px-3 sm:px-5 md:px-10 py-10 md:py-14 flex flex-col justify-center">
          <div className="border-l-4 border-[var(--color-signal)] pl-6 md:pl-8">
            {kicker && (
              <p className="text-[length:var(--text-micro)] uppercase tracking-[0.25em] font-bold text-[var(--color-signal)]">
                {kicker}
              </p>
            )}
            <Heading
              as="h1"
              size="page"
              className="mt-1 text-[var(--color-ink)] [overflow-wrap:anywhere]"
            >
              {title}
            </Heading>
            <p className="mt-3 max-w-[56ch] text-base md:text-lg text-[var(--color-ink-soft)] leading-relaxed">
              {description}
            </p>
            {badgeText && (
              <div className="mt-4 inline-flex items-center gap-2 border border-[var(--color-line)] bg-[var(--color-paper-soft)] px-3 py-1 text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                <span className="size-[0.375rem] rounded-full bg-[var(--color-signal)]" />
                {badgeText}
              </div>
            )}
            {children && <div className="mt-4">{children}</div>}
          </div>
        </div>

        {/* Right Architectural Visual Block (if present) */}
        {imageSrc && (
          <div
            className={cn(
              'w-full lg:w-[13.125rem] xl:w-[15rem] border-t lg:border-t-0 lg:border-l border-[var(--color-line)] relative overflow-hidden self-stretch',
              imageFit === 'contain' ? 'h-40 lg:h-auto lg:min-h-[22rem] bg-[var(--color-ink)]' : 'h-[13.75rem] lg:h-auto',
            )}
          >
            {imageFit === 'cover' && <div className="absolute inset-0 bg-[var(--color-signal)]/10 mix-blend-multiply z-10" />}
            <Image
              src={imageSrc}
              alt={imageAlt ?? ''}
              fill
              priority
              sizes="(min-width: 1280px) 240px, (min-width: 1024px) 210px, 100vw"
              className={
                imageFit === 'contain'
                  ? 'object-contain object-center'
                  : 'object-cover object-center'
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
