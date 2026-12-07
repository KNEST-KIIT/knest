import { asc, eq, isNotNull } from 'drizzle-orm'
import { db } from '@/db/client'
import { staffMfa, users } from '@/db/schema'
import type { StaffRole } from '@/server/auth/roles'

export type StaffMember = {
  id: string
  name: string | null
  email: string
  staffRole: StaffRole
  isActive: boolean
  /** True once the person has confirmed a second sign-in step. */
  mfaOn: boolean
}

/** Everyone who holds a staff role, with whether their second step is set up. The list is small by nature (a team, not a membership). */
export async function listStaff(): Promise<StaffMember[]> {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, staffRole: users.staffRole, isActive: users.isActive, confirmedAt: staffMfa.confirmedAt })
    .from(users)
    .leftJoin(staffMfa, eq(staffMfa.userId, users.id))
    .where(isNotNull(users.staffRole))
    .orderBy(asc(users.email))
  return rows.map(({ confirmedAt, staffRole, ...row }) => ({ ...row, staffRole: staffRole as StaffRole, mfaOn: confirmedAt !== null }))
}
