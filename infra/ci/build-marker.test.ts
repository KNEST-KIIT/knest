import { describe, expect, it } from 'vitest'
import { judgeBuild, sourceIdentity } from '../../scripts/lib/build-marker.mjs'

const SHA = 'a'.repeat(40)

describe('stale-build guard (audit Q-01, Q-02)', () => {
  it('refuses a missing build, so a DB-only partial green cannot read as a pass', () => {
    const v = judgeBuild({ buildIdExists: false, built: null, current: SHA })
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/pnpm build/)
  })

  it('refuses a build with no marker', () => {
    const v = judgeBuild({ buildIdExists: true, built: null, current: SHA })
    expect(v.ok).toBe(false)
    expect(v.reason).toMatch(/BUILD_COMMIT/)
  })

  it('refuses a build from another commit and names both', () => {
    const v = judgeBuild({ buildIdExists: true, built: `${'b'.repeat(40)}\n`, current: SHA })
    expect(v.ok).toBe(false)
    expect(v.reason).toContain('b'.repeat(40))
    expect(v.reason).toContain(SHA)
  })

  it('refuses a build made before a later uncommitted edit', () => {
    const v = judgeBuild({ buildIdExists: true, built: SHA, current: `${SHA}+0123456789ab` })
    expect(v.ok).toBe(false)
  })

  it('accepts a matching build', () => {
    expect(judgeBuild({ buildIdExists: true, built: `${SHA}\n`, current: SHA }).ok).toBe(true)
  })

  it('cannot judge without git and says so', () => {
    const v = judgeBuild({ buildIdExists: true, built: 'unknown', current: SHA })
    expect(v.ok).toBe(true)
    expect(v.reason).toMatch(/skipped/)
  })

  it('reports "unknown" outside a git checkout', () => {
    expect(sourceIdentity(process.platform === 'win32' ? 'C:\\' : '/')).toBe('unknown')
  })

  it('reads a real identity from this checkout', () => {
    expect(sourceIdentity(process.cwd())).toMatch(/^([0-9a-f]{40}(\+[0-9a-f]{12})?|unknown)$/)
  })
})
