import type { Metadata } from 'next'
import { PageHeader, Panel, TONE_FILL } from '@/components/admin'
import { requireAdminArea } from '@/server/auth/guards'
import { getSettings, type SettingState } from '@/server/admin/settings'
import { getAiSettings } from '@/server/hackathons/ai'
import { AiSettingsForm } from './ai-settings-form'

export const metadata: Metadata = { title: 'Settings — Admin' }
export const dynamic = 'force-dynamic'

const STATE: Record<SettingState, { tone: 'positive' | 'neutral' | 'caution'; label: string }> = {
  on: { tone: 'positive', label: 'In order' },
  off: { tone: 'neutral', label: 'Off' },
  warn: { tone: 'caution', label: 'Needs attention' },
}

export default async function SettingsPage() {
  await requireAdminArea('settings')
  const groups = getSettings()
  const ai = await getAiSettings()
  const attention = groups.flatMap((g) => g.items).filter((i) => i.state === 'warn').length

  return (
    <div>
      <PageHeader title="Settings" description="What is switched on and how this site is configured. These are set by the release, so changing one is a deployment, not a click." />

      {attention > 0 && (
        <p role="status" className="mb-6 rounded-[var(--radius-md)] border border-[var(--color-caution)] bg-[var(--color-paper-raised)] p-3 text-[length:var(--text-small)]">
          <strong>{attention} {attention === 1 ? 'setting needs' : 'settings need'} attention.</strong> They are marked below.
        </p>
      )}

      <div className="flex flex-col gap-6">
        {groups.map((group) => (
          <Panel key={group.title} title={group.title} description={group.description} bodyClassName="p-0">
            <ul className="divide-y divide-[var(--color-line)]">
              {group.items.map((item) => (
                <li key={item.label} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-ink)]">{item.label}</p>
                    <p className="text-[length:var(--text-small)] text-[var(--color-ink-soft)]">{item.detail}</p>
                  </div>
                  <p className="flex shrink-0 items-center gap-2 text-[length:var(--text-small)] font-medium [overflow-wrap:anywhere]">
                    <span aria-hidden="true" className={`size-[0.5rem] rounded-full ${TONE_FILL[STATE[item.state].tone]}`} />
                    {item.value}
                    <span className="sr-only">, {STATE[item.state].label}</span>
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
        <Panel title="AI review" description="Optional help for judging hackathons. Off until a super admin turns it on.">
          <AiSettingsForm enabled={ai.enabled} model={ai.model} keySet={ai.keySet} keyHint={ai.keyHint} />
        </Panel>
      </div>
    </div>
  )
}
