import { PageHeader, Panel, StatCard } from '@/components/admin'
import type { Metadata } from 'next'
import { EmptyState } from '@/components/ui'
import { requireAdminArea } from '@/server/auth/guards'
import { reconcileFunnel } from '@/server/analytics/reconcile'
import { FUNNEL_EVENTS, getActivatedBuildersCount, getEventCounts, getTableTruth, type FunnelStage } from '@/server/analytics/funnel'

export const metadata: Metadata = { title: 'Analytics — Admin' }

const STAGE_LABELS: Record<FunnelStage, string> = {
  acquisition: 'Acquisition',
  activation: 'Activation',
  intent: 'Intent',
  engagement: 'Engagement',
  outcomes: 'Outcomes',
}

const EVENT_LABELS: Record<string, string> = {
  landing_view: 'Landing views',
  journey_selector_choice: 'Journey selector choices',
  signup: 'Signups',
  onboarding_completed: 'Onboarding completed',
  program_view: 'Program views',
  application_start: 'Applications started',
  application_submit: 'Applications submitted',
  event_register: 'Event registrations',
  resource_view: 'Resource views',
  startup_view: 'Startup views',
  search_query: 'Searches',
  application_accepted: 'Applications accepted',
}

export default async function AnalyticsPage() {
  await requireAdminArea('analytics')
  const [counts, activatedBuilders, truth] = await Promise.all([getEventCounts(), getActivatedBuildersCount(), getTableTruth()])
  const totalEvents = Object.values(counts).reduce((sum, n) => sum + n, 0)
  const totalRecords = Object.values(truth).reduce((sum, n) => sum + n, 0)
  const reconciliation = reconcileFunnel(counts, truth).filter((row) => row.state !== 'match')

  return (
    <div>
      <PageHeader title="Analytics" />

      {totalEvents === 0 && totalRecords === 0 ? (
        <div className="mt-8">
          <EmptyState heading="No activity tracked yet" body="Funnel counts and database reconciliation checks will appear once members use the site." size="compact" />
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-6">
          <p className="max-w-[65ch] text-[var(--color-ink-soft)]">
            Each tile shows events recorded as people used the site. Where the same outcome is stored in the
            database, the records under it are the count to trust.
          </p>

          <Panel
            title="Activated Builders"
            description="Onboarded, with a journey stage set, and at least one of: started an application, registered for an event, or viewed a startup."
          >
            <p className="font-[family-name:var(--font-display)] text-[length:var(--text-display)] font-semibold leading-none tabular-nums text-[var(--color-ink)]">
              {activatedBuilders}
            </p>
          </Panel>

          {(Object.keys(FUNNEL_EVENTS) as FunnelStage[]).map((stage) => (
            <Panel key={stage} title={STAGE_LABELS[stage]}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {FUNNEL_EVENTS[stage].map((event) => (
                  <StatCard
                    key={event}
                    label={EVENT_LABELS[event] ?? event}
                    value={counts[event] ?? 0}
                    hint={event in truth ? `Records in the database: ${truth[event]}` : 'Events only. No database table holds this.'}
                  />
                ))}
              </div>
            </Panel>
          ))}

          <Panel title="Events against records">
            {reconciliation.length === 0 ? (
              <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">
                Every recorded event count agrees with its database records.
              </p>
            ) : (
              <ul className="flex flex-col gap-2 text-[length:var(--text-small)]">
                {reconciliation.map((row) => (
                  <li key={row.event} className="rounded-[var(--radius-md)] border border-[var(--color-line)] bg-[var(--color-paper)] p-3">
                    <strong>{EVENT_LABELS[row.event] ?? row.event}</strong>: {row.recorded} events, {row.records} records.{' '}
                    {row.note}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  )
}
