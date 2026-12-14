# 04. Quality and testing

## The checks, in the order to run them

| Check | Command | What it proves |
|---|---|---|
| Types | `pnpm typecheck` | The code compiles |
| Lint | `pnpm lint` | Style, hooks, no emoji in UI (a unit test also enforces it) |
| Unit tests | `pnpm test` | About 1,400 tests in 129 files: rules, templates, validation, edge guard, rate limits |
| Migration lint | `node scripts/lint-migrations.mjs` | Migrations only add; anything that removes or tightens needs a reasoned marker |
| Secret scan | `node scripts/scan-secrets.mjs` | No credentials in tracked files |
| Build | `pnpm build` | The production bundle builds |
| Bundle budget | `node scripts/check_bundle_budget.mjs` | First-load JS stays under the per-route limits in `scripts/bundle-budget.json` |
| Integration | `pnpm test:integration` | Real database and browser journeys, 37 files plus the layout suites |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, the production audit, a build, a migration from an empty
database, the integration suite and an image build on every push and pull request.

## Integration suite traps

- It **refuses to run against a stale build**. After any change to app code, run `pnpm build` first.
- Run the heavy files one batch at a time on a small machine; the browser suites take 80 to 110 seconds each.
- Test databases are created under the temp folder. If a run is killed they can be left behind.

## Layout and role audit (added this round)

- `tests/integration/130-layout-public`, `131-layout-member`, `132-layout-staff`: every public, member, lab-head and staff
  screen at 375, 1024 and 1280px must have no clipped or spilling text, no sideways scroll, and at phone width no control under
  24px or text field under 16px. The probes live in `scripts/audit/probes.mjs`.
- `pnpm audit:crawl` then `pnpm audit:summary`: signs in as each of the 16 seeded personas against a local sandbox and reports
  status, redirects, overflow, accessibility violations (axe), console errors, and the staff permission matrix. It refuses any
  host except localhost. See `scripts/audit/README.md`.
- `src/lib/design-drift.test.ts`: fails if a screen goes back to Tailwind's default radii or similar drift.

## Performance and budgets

First-load JavaScript (gzip) per route class, measured 2026-12-13: public and auth pages about 180-187 KB (limit 202), member
pages about 215 KB (limit 245), staff pages about 218 KB (limit 240), the CMS admin about 874 KB (limit 950, isolated from
public traffic). Core Web Vitals, load tests and database latency under load were **not measured**; they need a lab run or
field data.

## Running the whole platform locally

`pnpm dev:local` starts a sandbox with its own PostgreSQL, a mail catcher, and an S3 stand-in, with fictional accounts (see
`docs/LOCAL-TESTING.md`). It binds to loopback only. **The dev server's cache grows fast** (`.next/dev` reached 7 GB, and
`.next/cache` 2 GB): delete both after a session if disk is tight; they regenerate and are not committed.

## Things that look like bugs but are not

- Turbopack hot-reload errors (a 500 or "module was instantiated because it was required") while files are being edited.
- A one-off hydration warning that does not reproduce on a clean load.
- Contrast failures reported by axe in the first quarter-second of a page's entrance animation.
- Accessibility findings inside an embedded YouTube player (third-party markup).
