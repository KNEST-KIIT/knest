import { ButtonLink, Heading } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { nextStepsFor } from '@/server/applications/decision-copy'
import { FounderSwitch } from './founder-switch'

type Props = {
  applicationId: string
  status: string
  programTitle: string
  platformRole: string
  decisionMessage: { message: string; at: Date } | null
}

/**
 * The team's message for this decision (when they wrote one) and what to do next. Nothing here promises more than the
 * team can deliver: the standing steps come from src/server/applications/decision-copy.ts.
 */
export function NextSteps({ applicationId, status, programTitle, platformRole, decisionMessage }: Props) {
  const copy = nextStepsFor(status)
  return (
    <section aria-labelledby="next-steps" className="mt-8 max-w-prose">
      <Heading id="next-steps" as="h2" size="heading">
        What happens next
      </Heading>
      {decisionMessage && (
        <figure className="mt-4 rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-soft)] p-5">
          <figcaption className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-muted)]">Message from the KNEST team, {formatDate(decisionMessage.at)}</figcaption>
          <blockquote className="mt-2 whitespace-pre-wrap break-words">{decisionMessage.message}</blockquote>
        </figure>
      )}
      <ul className="mt-4 list-disc space-y-2 pl-5 text-[var(--color-ink-soft)]">
        {copy.nextSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ul>
      {copy.action && status !== 'accepted' && (
        <ButtonLink href={copy.action.href} variant="secondary" className="mt-4">
          {copy.action.label}
        </ButtonLink>
      )}
      {status === 'accepted' && platformRole !== 'founder' && (
        <div className="mt-6">
          <FounderSwitch applicationId={applicationId} programTitle={programTitle} />
        </div>
      )}
      {status === 'accepted' && platformRole === 'founder' && (
        <ButtonLink href="/dashboard" className="mt-4">
          Open your founder dashboard
        </ButtonLink>
      )}
    </section>
  )
}
