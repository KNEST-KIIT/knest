// Expand-then-contract migration lint (audit O-04). Rollback is image-only and migrations only move forward, so the
// previous release runs against the NEW schema after a rollback. A migration may therefore only ADD things. Anything
// that takes away or tightens (DROP, RENAME, type change, SET NOT NULL, NOT NULL column without a default) is a
// contract step, allowed only when it carries an explicit, reasoned marker:
//
//   -- knest:contract-ok <why it is safe: which earlier release stopped using this>      (SQL)
//   // knest:contract-ok <why>                                                           (Payload TypeScript)
//
// A bare marker with no reason does not count. The rule the marker asserts is: the code that used the thing was
// removed and deployed in an EARLIER release, so the image a rollback returns to no longer reads or writes it.
// This file holds the pure logic; scripts/lint-migrations.mjs is the CLI, and src/db/migration-safety.test.ts keeps
// the original per-file unit test.

export const DESTRUCTIVE = [
  { name: 'drops a table, column, type, schema or constraint', pattern: /\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA|CONSTRAINT)\b/i },
  { name: 'renames something', pattern: /\bRENAME\s+(TO|COLUMN|CONSTRAINT)\b/i },
  { name: 'changes a column type', pattern: /\bALTER\s+COLUMN\s+\S+\s+(SET\s+DATA\s+)?TYPE\b/i },
  { name: 'sets NOT NULL on an existing column', pattern: /\bSET\s+NOT\s+NULL\b/i },
  { name: 'truncates a table', pattern: /\bTRUNCATE\b/i },
]

/** A marker only counts with a reason of at least three words after it. */
export const MARKER = /knest:contract-ok[ \t]+\S+[ \t]+\S+[ \t]+\S+/

export function stripSqlComments(source) {
  return source.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ')
}

function addsRequiredColumnWithoutDefault(code) {
  return code
    .split(/;|-->\s*statement-breakpoint/)
    .some((statement) => /\bADD\s+COLUMN\b/i.test(statement) && /\bNOT\s+NULL\b/i.test(statement) && !/\bDEFAULT\b/i.test(statement))
}

/** Names of the breaking statements in a migration body (comments are ignored, so a comment cannot trip or hide one). */
export function findings(source) {
  const code = stripSqlComments(source).replace(/^\s*\/\/.*$/gm, ' ')
  const found = DESTRUCTIVE.filter(({ pattern }) => pattern.test(code)).map(({ name }) => name)
  if (addsRequiredColumnWithoutDefault(code)) found.push('adds a NOT NULL column with no default')
  return found
}

/** Only the `up` function of a Payload migration runs on deploy; `down` is full of DROP by design. */
export function upBody(source) {
  const start = source.indexOf('export async function up')
  if (start === -1) return source
  const down = source.indexOf('export async function down')
  return down > start ? source.slice(start, down) : source.slice(start)
}

/**
 * Judge one migration. `baseline` names files that predate the check. Returns { ok, findings, marker, hint? }.
 * ok is true when there is nothing breaking, or the breaking change carries a reasoned marker.
 */
export function judgeMigration(name, source, { baseline = new Set() } = {}) {
  if (baseline.has(name)) return { ok: true, findings: [], marker: false }
  const body = name.endsWith('.ts') ? upBody(source) : source
  const found = findings(body)
  if (found.length === 0) return { ok: true, findings: [], marker: false }
  // The marker lives in a comment, so look for it in the raw body, not the stripped one.
  if (MARKER.test(body)) return { ok: true, findings: found, marker: true }
  const bare = /knest:contract-ok/.test(body)
  return {
    ok: false,
    findings: found,
    marker: false,
    hint: bare
      ? 'the knest:contract-ok marker needs a reason of at least three words (which earlier release stopped using this)'
      : 'expand now, contract in a later release; or add `-- knest:contract-ok <which earlier release stopped using this>`',
  }
}
