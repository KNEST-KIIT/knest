# Task for the Antigravity agent: read-only review of three unreviewed areas

You are working in a git worktree of the KNEST platform (Next.js 16, Payload CMS 3, Drizzle on Postgres, Auth.js v5). Read `AGENTS.md` and `docs/delivery/HANDOVER-STATUS-2026-12-01.md` first.

## Rules

- **Do not edit any file except the one report named below.** Do not run installs, builds, servers, migrations or any network command. Do not commit.
- Do not read or print `.env*` files or any secret.
- Report only defects you can point to in the code, with file and line. No style opinions, no speculation, no generic advice. If an area is clean, say so in one line.

## Areas (they were not covered by `docs/audit/2026-11-02-edge-case-audit.md`)

1. Lab device UI: `src/app/lab-device/*` (device-app, device-context, pass-panel, scan-panel, parts) and `src/lib/lab-qr/`. Look for: a scan or pass shown after it expired, camera or stream not released on unmount, state that survives sign-out on a shared lab device, double submit of a scan, unhandled rejection paths, missing keyboard or screen-reader access.
2. Hackathon pages and actions: `src/app/(public)/hackathons/**`, `src/server/hackathons/*`. Look for: any exported function in a `'use server'` file that does not authorise its caller (every export is a public endpoint), missing input validation, a draft or private item reachable by address, race conditions in team join/leave and voting, unbounded text, and UI states that claim success when the server refused.
3. Remaining content readers: `src/server/content/*`. Look for: a draft or unpublished record returned to the public, a database error that reads as "not found", and cache entries that outlive a CMS save.

## Output

Write one file: `docs/audit/2026-12-01-antigravity-review.md` with this shape:

| # | Area | Severity (High, Medium, Low) | File:line | Defect | Concrete failing scenario | Suggested fix |

followed by a short "Checked and clean" list. Severity High means data exposure, authorisation bypass, or data loss. Keep it under 120 lines.
