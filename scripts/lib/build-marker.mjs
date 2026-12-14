// Identity of the source tree a `.next` build was made from (audit Q-01, Q-02).
//
// `postbuild` writes it to `.next/BUILD_COMMIT`; the integration suite's global setup recomputes it and refuses to run
// against a build made from different source. Identity is the HEAD commit plus, when the tree is dirty, a hash of the
// uncommitted source changes, so editing a file after building is caught too. Outside a git checkout (the Docker build
// context has no .git) the identity is the literal "unknown" and the guard cannot be applied.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const WATCHED = ['src', 'package.json', 'pnpm-lock.yaml', 'next.config.ts', 'tsconfig.json', 'postcss.config.mjs']

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 })
}

/** Returns `<sha>` for a clean tree, `<sha>+<12 hex>` for a dirty one, or `unknown` when git is unavailable. */
export function sourceIdentity(cwd = process.cwd()) {
  try {
    const head = git(['rev-parse', 'HEAD'], cwd).trim()
    if (!/^[0-9a-f]{40}$/.test(head)) return 'unknown'
    const diff = git(['diff', 'HEAD', '--', ...WATCHED], cwd)
    const untracked = git(['ls-files', '--others', '--exclude-standard', '--', ...WATCHED], cwd)
    if (!diff && !untracked) return head
    const hash = createHash('sha256').update(diff).update('\0').update(untracked).digest('hex').slice(0, 12)
    return `${head}+${hash}`
  } catch {
    return 'unknown'
  }
}

/**
 * Decides whether a build may be used. `built` is the content of `.next/BUILD_COMMIT` (or null when missing),
 * `current` the identity of the tree now. Returns `{ ok, reason }`.
 */
export function judgeBuild({ buildIdExists, built, current }) {
  if (!buildIdExists) {
    return { ok: false, reason: 'No production build found (.next/BUILD_ID is missing). Run `pnpm build` first; the integration suite never runs against "no server".' }
  }
  if (built === null || built === undefined) {
    return { ok: false, reason: '.next/BUILD_COMMIT is missing, so the build cannot be tied to this source tree. Rebuild with `pnpm build` (the postbuild step writes it).' }
  }
  const marker = String(built).trim()
  if (marker === 'unknown' || current === 'unknown') return { ok: true, reason: 'source identity unavailable (no git); stale-build guard skipped' }
  if (marker !== current) {
    return { ok: false, reason: `Stale build: .next was built from ${marker} but the source tree is now ${current}. Run \`pnpm build\` again.` }
  }
  return { ok: true, reason: 'build matches source' }
}
