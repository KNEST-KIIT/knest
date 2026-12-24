#!/usr/bin/env node
/**
 * Deterministic bundle budget (module 52). Reads the output of `next build`
 * and fails when the client JavaScript or CSS grows past the limits in
 * scripts/bundle-budget.json.
 *
 * It measures bytes on disk after gzip level 9 of every file in
 * .next/static/chunks and .next/static/css. That is a pure function of the
 * build output: no network, no browser, no timing, so it cannot flake. It is
 * not a Lighthouse score and does not claim to predict one; it stops a bundle
 * from quietly doubling.
 *
 * Usage: node scripts/check_bundle_budget.mjs [--print]
 *   --print  show the numbers and exit 0 (use when re-basing the budget)
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const staticDir = join(root, '.next', 'static')
const budget = JSON.parse(readFileSync(join(root, 'scripts', 'bundle-budget.json'), 'utf8'))
const printOnly = process.argv.includes('--print')

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
}

if (!existsSync(staticDir)) {
  console.error('No .next/static found. Run `pnpm build` first.')
  process.exit(2)
}

const files = walk(staticDir)
const gz = (path) => gzipSync(readFileSync(path), { level: 9 }).length
const js = files.filter((f) => f.endsWith('.js'))
const css = files.filter((f) => f.endsWith('.css'))

const totals = {
  jsGzipBytes: js.reduce((n, f) => n + gz(f), 0),
  cssGzipBytes: css.reduce((n, f) => n + gz(f), 0),
  largestJsChunkGzipBytes: Math.max(0, ...js.map(gz)),
}

let failed = false
for (const [key, value] of Object.entries(totals)) {
  const limit = budget[key]
  const over = typeof limit === 'number' && value > limit
  if (over) failed = true
  console.log(`${over ? 'FAIL' : 'ok  '} ${key}: ${value} bytes${typeof limit === 'number' ? ` (limit ${limit})` : ''}`)
}

// Per-route first-load budgets. The site-wide totals above are dominated by the CMS admin (about 900 KB gzip that no
// visitor downloads), so on their own they would let a 100 KB regression on a public page pass. Each route's first
// load is the gzip size of the chunks Next lists for it in .next/diagnostics/route-bundle-stats.json. The first
// budget whose pattern matches the route applies; a route that matches none is reported but not failed.
const statsFile = join(root, '.next', 'diagnostics', 'route-bundle-stats.json')
const gzCache = new Map()
const gzOf = (rel) => {
  // The stats file records Windows paths with backslashes when it is built on Windows.
  const full = join(root, rel.split(String.fromCharCode(92)).join('/'))
  if (!gzCache.has(full)) gzCache.set(full, existsSync(full) ? gz(full) : 0)
  return gzCache.get(full)
}
if (Array.isArray(budget.routes) && existsSync(statsFile)) {
  const stats = JSON.parse(readFileSync(statsFile, 'utf8'))
  const rows = stats
    .filter((r) => r.route && Array.isArray(r.firstLoadChunkPaths))
    .map((r) => ({ route: r.route, bytes: r.firstLoadChunkPaths.filter((p) => p.endsWith('.js')).reduce((n, p) => n + gzOf(p), 0) }))
    .sort((x, y) => y.bytes - x.bytes)
  console.log('\nPer-route first-load JS (gzip):')
  for (const row of rows) {
    const rule = budget.routes.find((b) => new RegExp(b.pattern).test(row.route))
    const over = rule && row.bytes > rule.maxGzipBytes
    if (over) failed = true
    if (printOnly || over) console.log(`${over ? 'FAIL' : 'ok  '} ${row.route}: ${row.bytes} bytes${rule ? ` (limit ${rule.maxGzipBytes}, ${rule.label})` : ' (no budget)'}`)
  }
}

if (printOnly) process.exit(0)
if (failed) {
  console.error('\nBundle budget exceeded. Reduce the bundle, or raise scripts/bundle-budget.json with a reason in the commit message.')
  process.exit(1)
}
