import type { Metadata } from 'next'
import Link from 'next/link'
import { ButtonLink, EmptyState, Heading } from '@/components/ui'
import { formatApplicationAnswer } from '@/lib/application-progress'
import { humanize } from '@/lib/humanize'
import { compareApplications } from '@/server/applications/review'
import { ProfileCard } from '../profile-card'

export const metadata: Metadata = { title: 'Compare applications — Admin' }
export const dynamic = 'force-dynamic'

export default async function CompareApplicationsPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const params = await searchParams
  const ids = [params.id ?? []].flat().filter((v) => typeof v === 'string' && v.length > 0 && v.length <= 64)
  const back = (
    <Link href="/admin/applications" className="mb-6 inline-block text-sm font-semibold text-[var(--color-signal)]">
      Back to applications
    </Link>
  )

  if (ids.length !== 2) {
    return (
      <div>
        {back}
        <Heading as="h1" size="title">
          Compare applications
        </Heading>
        <div className="mt-8">
          <EmptyState
            heading="Choose two applications"
            body={ids.length < 2 ? 'Tick two applications to the same program in the queue, then press Compare. You have chosen ' + ids.length + '.' : 'You can compare two applications at a time. Go back and tick exactly two.'}
            size="compact"
            action={<ButtonLink href="/admin/applications" variant="secondary" size="sm">Back to the queue</ButtonLink>}
          />
        </div>
      </div>
    )
  }

  const result = await compareApplications(ids[0]!, ids[1]!)
  if (!result.ok) {
    return (
      <div>
        {back}
        <Heading as="h1" size="title">
          Compare applications
        </Heading>
        <div className="mt-8">
          <EmptyState heading="These cannot be compared" body={result.error} size="compact" action={<ButtonLink href="/admin/applications" variant="secondary" size="sm">Back to the queue</ButtonLink>} />
        </div>
      </div>
    )
  }

  const { a, b } = result
  const sides = [a, b]
  const questions = a.program?.questions ?? []
  const answerFor = (side: typeof a, questionId: string) => new Map(side.answers.map((x) => [x.questionId, x.value])).get(questionId)
  const documentFor = (side: typeof a, questionId: string) => side.documents.find((d) => d.questionId === questionId)

  return (
    <div>
      {back}
      <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">{a.program?.title}</p>
      <Heading as="h1" size="title">
        Compare applications
      </Heading>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {sides.map((side) => (
          <div key={side.application.id} className="min-w-0">
            <Link href={`/admin/applications/${side.application.id}`} className="font-semibold text-[var(--color-signal)] underline">
              Open {side.applicant.name ?? side.applicant.email}
            </Link>
            <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Status: {humanize(side.application.status)}</p>
            <div className="mt-3">
              <ProfileCard profile={side.applicant} earlierApplications={side.earlierApplications} headingLevel="h2" />
            </div>
          </div>
        ))}
      </div>

      <section aria-labelledby="answers-heading" className="mt-10">
        <Heading id="answers-heading" as="h2" size="heading">
          Answers, question by question
        </Heading>
        {questions.length === 0 ? (
          <p className="mt-3 text-[var(--color-ink-soft)]">This program has no questions on record.</p>
        ) : (
          <div className="mt-4 flex flex-col divide-y divide-[var(--color-line)] border-y border-[var(--color-line)]">
            {questions.map((q) => (
              <div key={q.id} className="py-4">
                <p className="text-[length:var(--text-small)] font-medium text-[var(--color-ink-muted)]">{q.label}</p>
                <div className="mt-2 grid gap-4 md:grid-cols-2">
                  {sides.map((side) => {
                    const doc = documentFor(side, q.id)
                    return (
                      <div key={side.application.id} className="min-w-0 rounded-[var(--radius-sm)] bg-[var(--color-paper-soft)] p-3">
                        <p className="text-[length:var(--text-micro)] font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">{side.applicant.name ?? side.applicant.email}</p>
                        <p className="mt-1 whitespace-pre-wrap break-words">
                          {q.fieldType === 'file' ? (doc ? (doc.scanStatus === 'clean' ? doc.fileName : `${doc.fileName} (not available: it did not pass the malware check)`) : 'Nothing attached') : formatApplicationAnswer(answerFor(side, q.id), q.options) || 'No answer'}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
