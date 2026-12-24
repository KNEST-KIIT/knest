/**
 * KIIT affiliation (PM-10). Pure rules, no database. An address is a KIIT address when its domain is exactly
 * `kiit.ac.in` or a subdomain of it (`mail.kiit.ac.in`). Look-alikes such as `kiit.ac.in.evil.com`,
 * `notkiit.ac.in` or `kiit-ac.in` are not. The check is on the part after the LAST `@`.
 */

export type Affiliation = 'kiit_verified' | 'self_declared' | 'external'

export const AFFILIATION_LABELS: Record<Affiliation, string> = {
  kiit_verified: 'KIIT (verified e-mail)',
  self_declared: 'KIIT (self-declared)',
  external: 'Outside KIIT',
}

const KIIT_DOMAIN = 'kiit.ac.in'

export function isKiitEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const at = email.lastIndexOf('@')
  if (at < 0) return false
  const domain = email.slice(at + 1).trim().toLowerCase()
  return domain === KIIT_DOMAIN || domain.endsWith(`.${KIIT_DOMAIN}`)
}

/**
 * What an account's affiliation should be, given its current value. A verified KIIT address always wins and is the
 * only way to `kiit_verified`. A self-declaration is kept. Nothing here ever lowers a value (staff may do that).
 */
export function deriveAffiliation(input: { email: string | null | undefined; emailVerified: Date | null | undefined; current: Affiliation }): Affiliation {
  if (input.emailVerified && isKiitEmail(input.email)) return 'kiit_verified'
  return input.current
}

export function isAffiliation(value: unknown): value is Affiliation {
  return value === 'kiit_verified' || value === 'self_declared' || value === 'external'
}
