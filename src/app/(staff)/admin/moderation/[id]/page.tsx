import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Heading, Tag } from '@/components/ui'
import { formatEventTime } from '@/lib/dates'
import { REPORT_REASON_LABELS, type ReportReason } from '@/lib/community/rules'
import { getReport } from '@/server/community/moderation'
import { DecisionForm } from './decision-form'

export const metadata: Metadata = { title: 'Report — Moderation — Admin' }
export const dynamic = 'force-dynamic'

type Snapshot = { kind?: string; title?: string | null; body?: string; channel?: string; authorName?: string | null; postedAt?: string; name?: string | null; school?: string | null; graduationYear?: number | null; bio?: string | null; skills?: string[]; senderName?: string | null; sentAt?: string; context?: { senderName?: string | null; body: string; sentAt?: string }[] }

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const detail = await getReport(id)
  if (!detail) notFound()
  const { report, reporterName, handlerName, currentPost, author, history, reportsOnTarget } = detail
  const snap = report.snapshot as Snapshot
  const isOpen = report.status === 'open'

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/moderation" className="inline-flex min-h-[44px] items-center text-[length:var(--text-small)] font-medium text-[var(--color-signal)] underline underline-offset-4">
          Back to the queue
        </Link>
        <Heading as="h1" size="title" className="mt-1">
          {report.targetType === 'post' ? 'Reported post' : report.targetType === 'message' ? 'Reported private message' : 'Reported profile'}
        </Heading>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--color-ink-soft)]">
          <Tag>{REPORT_REASON_LABELS[report.reason as ReportReason] ?? report.reason}</Tag>
          <span>Reported by {reporterName ?? 'a former member'}, {formatEventTime(report.createdAt)}</span>
          <Tag tone={isOpen ? 'caution' : report.status === 'actioned' ? 'positive' : 'neutral'}>{report.status}</Tag>
        </p>
      </div>

      <section aria-labelledby="what" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-3">
        <Heading as="h2" size="heading">
          <span id="what">What was reported</span>
        </Heading>
        <p className="mt-1 text-[length:var(--text-small)] text-[var(--color-ink-muted)]">A frozen copy from the moment of the report. It does not change if the member edits or deletes the original.</p>
        {snap.kind === 'user' ? (
          <dl className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
            <dt className="font-medium">Name</dt>
            <dd>{snap.name ?? 'Not set'}</dd>
            <dt className="font-medium">School</dt>
            <dd>{[snap.school, snap.graduationYear].filter(Boolean).join(', ') || 'Not set'}</dd>
            <dt className="font-medium">About</dt>
            <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{snap.bio || 'Not set'}</dd>
            <dt className="font-medium">Skills</dt>
            <dd>{snap.skills?.join(', ') || 'None'}</dd>
          </dl>
        ) : snap.kind === 'message' ? (
          <div className="mt-3 space-y-2">
            <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              A private message between two members who accepted an intro. Only the reported message and the few before it were copied; the thread was closed for both when it was reported.
            </p>
            {(snap.context ?? []).length > 0 && (
              <ol className="space-y-1 border-l-2 border-[var(--color-line)] pl-3" aria-label="Messages before the reported one">
                {(snap.context ?? []).map((c, i) => (
                  <li key={i} className="text-[var(--color-ink-soft)]">
                    <span className="font-medium">{c.senderName ?? 'Former member'}</span>
                    {c.sentAt ? <span className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">, {formatEventTime(c.sentAt)}</span> : null}
                    <span className="block whitespace-pre-wrap [overflow-wrap:anywhere]">{c.body}</span>
                  </li>
                ))}
              </ol>
            )}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-line-strong)] p-2">
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
                Reported message from {snap.senderName ?? 'a former member'}
                {snap.sentAt ? `, ${formatEventTime(snap.sentAt)}` : ''}
              </p>
              <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{snap.body}</p>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">
              {snap.authorName ?? 'Former member'} in {snap.channel ?? 'a channel'}
              {snap.postedAt ? `, ${formatEventTime(snap.postedAt)}` : ''}
            </p>
            {snap.title && <p className="mt-1 font-semibold">{snap.title}</p>}
            <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{snap.body}</p>
          </div>
        )}
        {report.note && (
          <p className="mt-3 border-t border-[var(--color-line)] pt-3 whitespace-pre-wrap">
            <span className="font-medium">Reporter’s note:</span> {report.note}
          </p>
        )}
      </section>

      <section aria-labelledby="context" className="rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)] p-3">
        <Heading as="h2" size="heading">
          <span id="context">Context</span>
        </Heading>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
          <li>{reportsOnTarget === 1 ? 'This is the only report on this item.' : `${reportsOnTarget} reports on this item in total.`}</li>
          {report.targetType === 'post' && (
            <li>
              Post now:{' '}
              {!currentPost ? 'gone' : currentPost.deletedAt ? 'deleted by its author' : currentPost.status === 'visible' ? 'visible' : currentPost.status}
              {currentPost?.editedAt ? ', edited since posting' : ''}
            </li>
          )}
          {author && (
            <li>
              Member: {author.name ?? 'Unnamed'}
              {author.staffRole ? ' (staff account: sanctions are not available here)' : ''}; strikes: {author.strikeCount ?? 0}
              {author.mutedUntil && author.mutedUntil > new Date(report.createdAt) ? `; muted until ${formatEventTime(author.mutedUntil)}` : ''}
              {author.suspendedUntil && author.suspendedUntil > new Date(report.createdAt) ? `; suspended until ${formatEventTime(author.suspendedUntil)}` : ''}
            </li>
          )}
        </ul>
      </section>

      {history.length > 0 && (
        <section aria-labelledby="history">
          <Heading as="h2" size="heading">
            <span id="history">Decisions on this report</span>
          </Heading>
          <ul className="mt-3 divide-y divide-[var(--color-line)] rounded-[var(--radius-lg)] border border-[var(--color-line)] bg-[var(--color-paper-raised)]">
            {history.map((h) => (
              <li key={h.id} className="px-3 py-2 text-[length:var(--text-small)]">
                <strong>{h.action.replace(/^community_report_/, '').replace(/_/g, ' ')}</strong> by {h.actorName ?? 'staff'}, {formatEventTime(h.createdAt)}
                {typeof (h.after as { reason?: unknown } | null)?.reason === 'string' && <span className="block text-[var(--color-ink-soft)]">Reason: {(h.after as { reason: string }).reason}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="decide">
        <Heading as="h2" size="heading">
          <span id="decide">{isOpen ? 'Your decision' : 'Outcome'}</span>
        </Heading>
        {isOpen ? (
          <div className="mt-3 max-w-xl">
            <DecisionForm reportId={report.id} targetType={report.targetType} />
          </div>
        ) : (
          <p className="mt-2 text-[var(--color-ink-soft)]">
            {report.status === 'actioned' ? 'Actioned' : 'Dismissed'} ({report.resolution}) by {handlerName ?? 'staff'}
            {report.handledAt ? `, ${formatEventTime(report.handledAt)}` : ''}. This report is closed.
          </p>
        )}
      </section>
    </div>
  )
}
