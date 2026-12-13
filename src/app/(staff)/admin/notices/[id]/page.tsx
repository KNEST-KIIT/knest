import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PageHeader, Panel } from '@/components/admin'
import { Avatar } from '@/components/ui/avatar'
import { Tag } from '@/components/ui'
import { formatDate } from '@/lib/dates'
import { getNotice, getNoticeDelivery } from '@/server/notices/service'
import { NoticeControls } from '../notice-controls'

export const metadata: Metadata = { title: 'Notice — Admin' }
export const dynamic = 'force-dynamic'

const AUDIENCE_LABELS: Record<string, string> = {
  all_students: 'All students',
  everyone: 'Everyone on KNEST',
  roles: 'Chosen kinds of member',
  program_applicants: 'Applicants to a program',
  room: 'Students in an incubation room',
  selected: 'Chosen people',
  event: 'People registered for an event',
  hackathon: 'Participants of a hackathon',
}

export default async function NoticeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const detail = await getNotice(id)
  if (!detail) notFound()
  const { notice, people, preview, previewError } = detail
  const sent = notice.status === 'sent'
  const delivery = sent && notice.sendEmail ? await getNoticeDelivery(id) : null

  return (
    <div>
      <PageHeader
        crumbs={[{ label: 'Notices', href: '/admin/notices' }, { label: notice.title }]}
        title={notice.title}
        meta={sent ? <Tag tone="positive">Sent</Tag> : <Tag tone="caution">Draft</Tag>}
        description={sent ? `Sent ${formatDate(notice.sentAt ?? notice.createdAt)} to ${notice.recipientCount} ${notice.recipientCount === 1 ? 'person' : 'people'}.` : 'Not sent yet. Check the audience, then send or delete it.'}
        actions={!sent ? <NoticeControls id={notice.id} title={notice.title} count={preview?.count ?? null} broad={preview?.broad ?? false} /> : undefined}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Message" className="lg:col-span-2">
          <p className="whitespace-pre-wrap text-[var(--color-ink)] [overflow-wrap:anywhere]">{notice.body}</p>
          <dl className="mt-4 grid gap-3 border-t border-[var(--color-line)] pt-4 text-[length:var(--text-small)] sm:grid-cols-3">
            <div>
              <dt className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">For</dt>
              <dd>{AUDIENCE_LABELS[notice.audience] ?? notice.audience}</dd>
            </div>
            <div>
              <dt className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Channel</dt>
              <dd>{notice.sendEmail ? 'In-app and email' : 'In-app only'}</dd>
            </div>
            {sent && (
              <div>
                <dt className="text-[length:var(--text-micro)] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">Skipped</dt>
                <dd>{notice.skippedCount} {notice.skippedCount === 1 ? 'address' : 'addresses'} did not match an account</dd>
              </div>
            )}
          </dl>
        </Panel>

        {!sent ? (
          <Panel title="Who it reaches" description="Counted from the live records, the same way the send does it.">
            {previewError ? (
              <p className="text-[var(--color-critical)]">{previewError}</p>
            ) : preview ? (
              <>
                <p className="font-semibold">
                  {preview.count} {preview.count === 1 ? 'person' : 'people'}
                </p>
                <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{preview.label}</p>
                {preview.unmatched.length > 0 && <p className="mt-2 text-[length:var(--text-small)]">{preview.unmatched.length} chosen {preview.unmatched.length === 1 ? 'address does' : 'addresses do'} not match an account and will be skipped.</p>}
              </>
            ) : null}
          </Panel>
        ) : (
          <div className="flex flex-col gap-6">
          {delivery && (
            <Panel title="Email delivery" description="Updated as the mail queue works through the list. Failed means every retry was used up.">
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <dd className="font-[family-name:var(--font-display)] text-[length:var(--text-title)]">{delivery.sent}</dd>
                  <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Delivered</dt>
                </div>
                <div>
                  <dd className="font-[family-name:var(--font-display)] text-[length:var(--text-title)]">{delivery.waiting}</dd>
                  <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Waiting</dt>
                </div>
                <div>
                  <dd className="font-[family-name:var(--font-display)] text-[length:var(--text-title)]">{delivery.failed}</dd>
                  <dt className="text-[length:var(--text-small)] text-[var(--color-ink-muted)]">Failed</dt>
                </div>
              </dl>
            </Panel>
          )}
          <Panel title="Reached" description={people.length < notice.recipientCount ? `The first ${people.length} of ${notice.recipientCount}.` : `${people.length} ${people.length === 1 ? 'person' : 'people'}.`} bodyClassName="p-0">
            <ul className="max-h-[28rem] divide-y divide-[var(--color-line)] overflow-y-auto">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2 text-[length:var(--text-small)]">
                  <Avatar name={p.name ?? p.email} size="xs" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-medium">{p.name ?? p.email}</span>
                    {p.name && <span className="block text-[length:var(--text-micro)] text-[var(--color-ink-muted)]">{p.email}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          </div>
        )}
      </div>
    </div>
  )
}
