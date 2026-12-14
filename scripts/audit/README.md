# Layout and role audit

Two things share the same in-browser probes (`probes.mjs`):

| | What it is | When to use it |
|---|---|---|
| `tests/integration/130-layout-public`, `131-layout-member`, `132-layout-staff` | Assertions. Every public page, member screen, lab-head screen and staff screen at 375, 1024 and 1280px. | Runs with the integration suite and fails a change that clips text, scrolls sideways, or ships a phone control under 24px or a text field under 16px. |
| `pnpm audit:crawl` then `pnpm audit:summary` | A report. All 16 seeded personas, desktop and phone, with axe, console errors, redirects and screenshots. | Before a release, or when you want the whole picture rather than a pass or fail. |

## The probes

- `findClippedText` measures where glyphs actually land. A heading wider than its column is cut off by an
  `overflow:hidden` parent, the page never scrolls sideways, and `scrollWidth` equals `clientWidth`, so a plain
  overflow check passes. The homepage headline was clipped at 1024 to 1280px for exactly this reason. It ignores
  screen-reader-only text, text hidden until hover, and labels that truncate with an ellipsis on purpose.
- `findOverflowing` names the innermost elements that make the page wider than the window.
- `measurePage` reports overflow, controls under 24px, text fields under 16px, heading structure and empty links.

The probes are plain JavaScript on purpose: they run inside the page, so a transpiler must not inject helpers
(such as `__name`) that do not exist there.

## Running the crawl

```
pnpm dev:local                      # the sandbox, in another terminal
pnpm audit:crawl                    # all personas into ./audit-out (gitignored)
pnpm audit:summary                  # exits 1 on server errors, overflow, clipped text, serious axe, or a non-staff persona reaching /admin
AUDIT_PERSONAS=admin,student AUDIT_ROUTES=/dashboard,/admin/audit pnpm audit:crawl
```

It refuses any host except localhost, because it signs in with the seeded demo password. Use a relative
`AUDIT_OUT` or leave it unset: an absolute Git Bash path such as `/c/Users/...` is read by Windows Node as
`C:\c\Users\...`.

## Reading the results

- `timeouts or aborted loads` usually means the dev server was recompiling (Turbopack hot reload). Re-run the
  route before treating it as a bug.
- `pages without exactly one h1` includes screens that are intentionally hidden for a role (the page renders
  the 404 screen with HTTP 200 because `notFound()` runs after streaming starts).
- The integration suite needs a fresh `pnpm build` first and refuses to run against a stale one.
