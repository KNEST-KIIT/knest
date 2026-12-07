import { absoluteUrl, siteUrl } from '@/lib/site-url'
import { isCommunityEnabled, isLabAttendanceQrEnabled, isLabBookingEnabled } from '@/server/features'
import { turnstileSiteKey } from '@/server/security/turnstile'

export type SettingState = 'on' | 'off' | 'warn'
export type Setting = { label: string; detail: string; state: SettingState; value: string }
export type SettingsGroup = { title: string; description: string; items: Setting[] }

/** Cloudflare's published test keys: the check passes for everyone, so a site using one is not protected. */
const TURNSTILE_TEST_KEYS = new Set(['1x00000000000000000000AA', '2x00000000000000000000AB', '3x00000000000000000000FF'])

/**
 * What is switched on and how the running site is configured. Read only: these come from the environment the
 * release sets, so changing one is a release or a stack update, not a click here. No secret is ever shown, only
 * whether it is set.
 */
export function getSettings(env: { [name: string]: string | undefined } = process.env): SettingsGroup[] {
  const site = turnstileSiteKey(env)
  const turnstile: Setting = !site
    ? { label: 'Bot check (Turnstile)', detail: 'No site key is set, so sign-in and forms are not protected.', state: 'warn', value: 'Not set' }
    : TURNSTILE_TEST_KEYS.has(site)
      ? { label: 'Bot check (Turnstile)', detail: 'A Cloudflare test key is in use; the check passes for everyone.', state: 'warn', value: 'Test key' }
      : { label: 'Bot check (Turnstile)', detail: 'A real site key is set. The matching secret is held in Secrets Manager.', state: 'on', value: 'Protected' }
  const indexing = env.SITE_INDEXING === 'on'
  const ses = env.EMAIL_TRANSPORT === 'ses'

  return [
    {
      title: 'Features',
      description: 'Switched by the release. A feature that is off answers 404 and is hidden everywhere.',
      items: [
        { label: 'Community', detail: 'Connections, co-founder matching and the moderation queue.', state: isCommunityEnabled(env) ? 'on' : 'off', value: isCommunityEnabled(env) ? 'On' : 'Off' },
        { label: 'Lab booking', detail: 'Members book lab sessions; lab staff decide them.', state: isLabBookingEnabled(env) ? 'on' : 'off', value: isLabBookingEnabled(env) ? 'On' : 'Off' },
        { label: 'Lab QR attendance', detail: 'Check-in at a lab by scanning a code.', state: isLabAttendanceQrEnabled(env) ? 'on' : 'off', value: isLabAttendanceQrEnabled(env) ? 'On' : 'Off' },
      ],
    },
    {
      title: 'Visibility and security',
      description: 'How the site presents itself and how it defends its forms.',
      items: [
        {
          label: 'Search engines',
          detail: indexing ? 'Pages can be found in search results.' : 'Every page asks search engines not to index it. Turn on when the site is ready to be found.',
          state: indexing ? 'on' : 'off',
          value: indexing ? 'Open' : 'Hidden',
        },
        turnstile,
        { label: 'Site address', detail: 'Used in emails, sign-in callbacks and canonical links.', state: siteUrl().startsWith('https://') ? 'on' : 'warn', value: absoluteUrl('/') },
      ],
    },
    {
      title: 'Email',
      description: 'Outgoing mail: invitations, verification, notifications.',
      items: [
        {
          label: 'Delivery',
          detail: ses ? 'Sent through Amazon SES, with retries from the outbox.' : 'Not sent through SES. Mail is written to the log only.',
          state: ses ? 'on' : 'warn',
          value: ses ? 'Amazon SES' : 'Log only',
        },
        { label: 'From address', detail: 'The sender shown on every message.', state: env.EMAIL_FROM ? 'on' : 'warn', value: env.EMAIL_FROM ?? 'Default' },
      ],
    },
  ]
}
