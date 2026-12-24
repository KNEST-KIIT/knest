import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Project rule: no emoji in the product UI. Icons are inline SVG or plain words.
 * scripts/check_no_emoji.py guards the design kit, not src, so emoji reached the dashboards and the
 * hackathon screens unnoticed. This looks at the UI files themselves.
 *
 * Pictographs and dingbats only. Arrows and typographic marks are fine, and command-line scripts
 * under src/db may print check marks to a terminal.
 */
const PICTOGRAPH = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{26FF}\u{2705}\u{2728}\u{2733}\u{274C}\u{2753}-\u{2757}\u{2764}\u{FE0F}\u{20E3}]/u

function* uiFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name === 'db' || name === 'node_modules') continue
      yield* uiFiles(full)
    } else if (/\.tsx$/.test(name) && !/\.test\./.test(name)) {
      yield full
    }
  }
}

describe('product UI', () => {
  it('contains no emoji or pictograph', () => {
    const root = path.resolve(import.meta.dirname, '..')
    const found: string[] = []
    for (const file of uiFiles(root)) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const hit = PICTOGRAPH.exec(line)
        if (hit) found.push(`${path.relative(root, file)}:${i + 1} ${JSON.stringify(hit[0])}`)
      })
    }
    expect(found).toEqual([])
  })
})
