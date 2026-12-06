#!/usr/bin/env node
// CI migration lint (audit O-04). Usage:
//   node scripts/lint-migrations.mjs                 judge every migration (minus the baseline)
//   node scripts/lint-migrations.mjs --dir <path>    judge the .sql and .ts files of another directory (used by the tests)
// Exit 1 when a migration drops, renames, retypes or tightens something without a reasoned contract marker.
// Exit 2 when it found nothing to judge (it refuses to pass on nothing).
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { judgeMigration } from './lib/migration-lint.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** Migrations that predate this check. Anything new is judged. */
const BASELINE = new Set(['20261009_083013_drop_cms_lab_bookings.ts'])

const args = process.argv.slice(2)
const dirFlag = args.indexOf('--dir')
const dirs = dirFlag >= 0 ? [path.resolve(args[dirFlag + 1])] : [path.join(root, 'src/db/migrations'), path.join(root, 'src/migrations')]

let failed = 0
let checked = 0
for (const dir of dirs) {
  let files = []
  try {
    files = readdirSync(dir).filter((f) => (f.endsWith('.sql') || f.endsWith('.ts')) && f !== 'index.ts' && !f.endsWith('.test.ts'))
  } catch {
    console.error(`migration lint: cannot read ${dir}`)
    process.exit(2)
  }
  for (const file of files.sort()) {
    checked += 1
    const verdict = judgeMigration(file, readFileSync(path.join(dir, file), 'utf8'), { baseline: BASELINE })
    if (!verdict.ok) {
      failed += 1
      console.error(`FAIL ${path.relative(root, path.join(dir, file))}: ${verdict.findings.join('; ')}. ${verdict.hint}`)
    } else if (verdict.marker) {
      console.log(`note ${file}: contract step accepted (${verdict.findings.join('; ')})`)
    }
  }
}
if (checked === 0) {
  console.error('migration lint: no migrations found, refusing to pass on nothing')
  process.exit(2)
}
console.log(`migration lint: ${checked} migrations checked, ${failed} failing`)
process.exit(failed ? 1 : 0)
