import type { DefaultSession } from 'next-auth'
import type { MfaState } from '@/server/auth/mfa/service'
import type { JourneyStage, PlatformRole, StaffRole } from '@/server/auth/roles'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      platformRole: PlatformRole
      /** Null for non-staff. Non-null is what grants /admin access. */
      staffRole: StaffRole | null
      /** Where this session stands on the staff second factor (S-03). */
      staffMfa: MfaState
      onboardingComplete: boolean
      journeyStage: JourneyStage | null
    } & DefaultSession['user']
  }
}
