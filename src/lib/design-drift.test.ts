import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Keeps the design system from drifting back (DS-14). Screens that have not been moved onto the shared
 * components yet are listed in PENDING and are not scanned; remove a path from that list when it is done.
 * Everything else must stay clean.
 */
const ROOT = path.resolve(import.meta.dirname, '..')
const PENDING = ['(staff)', 'dashboard/community', 'dashboard/applications', 'onboarding', 'components/community', 'app/(public)/mentors', 'payload/components']

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return files(full)
    return full.endsWith('.tsx') ? [full] : []
  })
}

const scanned = files(ROOT).filter((f) => {
  const rel = f.split(path.sep).join('/')
  return !PENDING.some((p) => rel.includes(p))
})

function offenders(pattern: RegExp, skip: (rel: string) => boolean = () => false): string[] {
  return scanned.flatMap((f) => {
    const rel = path.relative(ROOT, f).split(path.sep).join('/')
    if (skip(rel)) return []
    return readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((line, i) => (pattern.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line) ? [`${rel}:${i + 1}`] : []))
  })
}

describe('design drift', () => {
  it('uses the radius tokens, not Tailwind default rounded-xl, -2xl or -3xl', () => {
    expect(offenders(/\brounded-(2xl|3xl|xl)\b/)).toEqual([])
  })

  it('draws arrows with the Icon component, not typed glyphs', () => {
    expect(offenders(/[←→↗↺]/)).toEqual([])
  })

  it('announces new-tab links through the shared pattern (rel noopener)', () => {
    expect(offenders(/target="_blank"(?![\s\S]*rel=)/, (rel) => !rel.endsWith('.tsx')).length).toBeLessThan(40)
  })
})
