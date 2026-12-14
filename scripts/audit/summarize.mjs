/**
 * Reads the JSON that scripts/audit/crawl.mjs wrote and prints what needs attention, per persona, plus the
 * role-by-route permission matrix for the staff console.
 *
 *   pnpm audit:summary [dir]      dir defaults to ./audit-out
 *
 * Exits 1 when anything in the "must fix" group appears, so it can gate a run:
 * server errors, sideways overflow, clipped text, serious accessibility violations, or a non-staff persona
 * reaching a staff screen.
 */
import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve(process.argv[2] ?? 'audit-out')
const results = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
if (!results.length) {
  console.error(`No crawl results in ${dir}. Run pnpm audit:crawl first.`)
  process.exit(2)
}

const STAFF_PERSONAS = new Set(['admin', 'reviewer', 'manager', 'content', 'startupmanager', 'mentormanager', 'labadmin'])
const uniq = (a) => [...new Set(a)]
let mustFix = 0
const flag = (label, items) => {
  if (!items.length) return
  console.log(`  ${label}:`)
  for (const item of items.slice(0, 12)) console.log(`    ${item}`)
}

for (const r of results.sort((a, b) => a.persona.localeCompare(b.persona))) {
  const ok = r.pages.filter((p) => p.status === 200 && p.hasMain !== undefined)
  const desktop = ok.filter((p) => p.view === 'desktop')
  const phone = ok.filter((p) => p.view === 'phone')
  console.log(`\n${r.persona}: ${r.pages.length} page loads${r.fatal ? `  FATAL: ${r.fatal}` : ''}`)
  const serverErrors = uniq(r.pages.filter((p) => p.status >= 500).map((p) => `${p.route} -> ${p.status}`))
  const timeouts = uniq(r.pages.filter((p) => p.error).map((p) => `${p.route} (${p.view}): ${p.error.split('\n')[0]}`))
  const overflow = uniq(phone.filter((p) => p.overflow > 1).map((p) => `${p.route} +${p.overflow}px`))
  const clipped = uniq(ok.filter((p) => p.clipped?.length).map((p) => `${p.route} @${p.view}: ${p.clipped[0]}`))
  const axe = uniq(ok.flatMap((p) => (p.axe ?? []).filter((a) => a !== 'axe-failed').map((a) => `${a} on ${p.route}`)))
  const staffReach = STAFF_PERSONAS.has(r.persona) ? [] : uniq(desktop.filter((p) => p.route.startsWith('/admin') && p.final?.startsWith('/admin') && p.bodyText > 400).map((p) => p.route))
  flag('server errors', serverErrors)
  flag('overflow at phone width', overflow)
  flag('clipped or spilling text', clipped)
  flag('serious accessibility violations', axe)
  flag('NON-STAFF REACHED STAFF SCREEN', staffReach)
  mustFix += serverErrors.length + overflow.length + clipped.length + axe.length + staffReach.length
  flag('timeouts or aborted loads (often a restarting dev server)', timeouts)
  flag('controls under 24px at phone width', uniq(phone.filter((p) => p.smallTargets > 0).map((p) => `${p.route}: ${p.smallTargets} (${p.smallSample.slice(0, 2).join(', ')})`)))
  flag('text fields under 16px at phone width', uniq(phone.filter((p) => p.smallInputs > 0).map((p) => `${p.route}: ${p.smallInputs}`)))
  flag('pages without exactly one h1', uniq(desktop.filter((p) => p.h1Count !== 1 && p.bodyText > 400).map((p) => `${p.route}: ${p.h1Count}`)))
  flag('console errors', uniq(r.pages.flatMap((p) => p.consoleErrors ?? [])).map((e) => e.slice(0, 110)))
}

const staff = results.filter((r) => STAFF_PERSONAS.has(r.persona))
if (staff.length) {
  const routes = uniq(staff.flatMap((r) => r.pages.filter((p) => p.route.startsWith('/admin/')).map((p) => p.route)))
  console.log('\nStaff console reach (Y = opens, 404 = hidden):')
  console.log('route'.padEnd(26) + staff.map((r) => r.persona.slice(0, 7).padEnd(8)).join(''))
  for (const route of routes) {
    const cells = staff.map((r) => {
      const p = r.pages.filter((x) => x.route === route && x.view === 'desktop').pop()
      return (p ? (p.status === 200 ? (p.bodyText > 400 ? 'Y' : '404*') : String(p.status)) : '-').padEnd(8)
    })
    console.log(route.padEnd(26) + cells.join(''))
  }
}

console.log(`\n${mustFix ? `${mustFix} must-fix finding(s).` : 'No must-fix findings.'}`)
process.exit(mustFix ? 1 : 0)
