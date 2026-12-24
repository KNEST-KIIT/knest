import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findings, judgeMigration } from '../../scripts/lib/migration-lint.mjs'

const root = path.resolve(import.meta.dirname, '../..')
const fixture = readFileSync(path.join(import.meta.dirname, 'fixtures/destructive-migration.sql'), 'utf8')

function runCli(dir?: string) {
  const args = [path.join(root, 'scripts/lint-migrations.mjs'), ...(dir ? ['--dir', dir] : [])]
  return spawnSync(process.execPath, args, { encoding: 'utf8' })
}

describe('migration lint (audit O-04)', () => {
  it('rejects the sample destructive migration, naming every breaking statement', () => {
    const verdict = judgeMigration('0099_sample.sql', fixture)
    expect(verdict.ok).toBe(false)
    expect(verdict.findings).toEqual(expect.arrayContaining(['renames something', 'adds a NOT NULL column with no default']))
    expect(verdict.findings.some((f: string) => f.startsWith('drops'))).toBe(true)
  })

  it('accepts the same migration only with a reasoned contract marker', () => {
    expect(judgeMigration('0099.sql', `-- knest:contract-ok column unused since release 0017\n${fixture}`).ok).toBe(true)
    expect(judgeMigration('0099.sql', `-- knest:contract-ok yes\n${fixture}`).ok).toBe(false)
    expect(judgeMigration('0099.sql', `-- knest:contract-ok\n${fixture}`).ok).toBe(false)
  })

  it('lets additive changes through and ignores words inside comments', () => {
    expect(findings('ALTER TABLE x ADD COLUMN a text;\nCREATE INDEX i ON x (a);')).toEqual([])
    expect(findings("ALTER TABLE x ADD COLUMN a text NOT NULL DEFAULT '';")).toEqual([])
    expect(findings('-- we will DROP COLUMN later, not now\nCREATE TABLE z (id text);')).toEqual([])
  })

  it('judges only the up function of a Payload migration', () => {
    const source =
      'export async function up(db) { await db.execute(sql`ALTER TABLE x ADD COLUMN a text`) }\nexport async function down(db) { await db.execute(sql`ALTER TABLE x DROP COLUMN a`) }'
    expect(judgeMigration('2026_x.ts', source).ok).toBe(true)
  })

  it('the CLI fails on a directory holding the destructive sample and passes on an additive one', () => {
    const bad = mkdtempSync(path.join(os.tmpdir(), 'mig-bad-'))
    writeFileSync(path.join(bad, '0099_sample.sql'), fixture)
    const failed = runCli(bad)
    expect(failed.status).toBe(1)
    expect(failed.stderr).toContain('0099_sample.sql')

    const good = mkdtempSync(path.join(os.tmpdir(), 'mig-good-'))
    writeFileSync(path.join(good, '0100_additive.sql'), 'CREATE INDEX i ON app.t (a);')
    expect(runCli(good).status).toBe(0)
  })

  it('the CLI refuses to pass on an empty directory', () => {
    expect(runCli(mkdtempSync(path.join(os.tmpdir(), 'mig-empty-'))).status).toBe(2)
  })

  it('every real migration in this repository passes', () => {
    const real = runCli()
    expect(real.stderr).toBe('')
    expect(real.status).toBe(0)
  })
})
