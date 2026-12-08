import 'server-only'

import { memberNav } from '@/components/shell/nav-config'
import type { SessionUser } from '@/server/auth/guards'
import type { StaffRole } from '@/server/auth/roles'
import { isCommunityEnabled, isLabBookingEnabled } from '@/server/features'
import { isLabAdmin, labsRunBy } from '@/server/labs/access'
import { countUnread } from '@/server/notifications/actions'
import { listMyJudging } from '@/server/hackathons/console'

/** Public pages a signed-in member legitimately uses; they render inside the product shell for them. */
const MEMBER_USEFUL_PREFIXES = ['/programs', '/mentors', '/events', '/hackathons', '/startups', '/resources', '/ecosystem', '/invest', '/ventures', '/blog', '/contact', '/search']

export function isMemberUsefulPath(pathname: string | null): boolean {
  if (!pathname) return false
  return MEMBER_USEFUL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

/** Everything the signed-in shell needs about one member: nav (respecting flags and roles) and the unread count. */
export async function memberShellProps(user: SessionUser) {
  const labs = isLabBookingEnabled()
  const [unreadCount, runsLabs, judging] = await Promise.all([
    countUnread(user.id),
    labs ? labsRunBy(user.id).then((rows) => isLabAdmin((user.staffRole ?? null) as StaffRole | null) || rows.length > 0) : Promise.resolve(false),
    listMyJudging(user.id),
  ])
  return { unreadCount, sections: memberNav({ labs, community: isCommunityEnabled(), runsLabs, staff: Boolean(user.staffRole), judges: judging.length > 0, platformRole: user.platformRole }) }
}
