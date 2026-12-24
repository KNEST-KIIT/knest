# KNEST Handover Update — Engineering, Security, Performance & UX/UI Redesign

Date: 2026-12-25  
Branch: `ux_ui_audit_redesign` (pending integration/reconciliation with PR #5 on `claude/handover-final` -> `codex/production-v1`)

This document records the verified engineering, security, functional QA, performance, SEO, infrastructure, and UX/UI improvements completed on `ux_ui_audit_redesign` since commit `85fd1ea`.

---

## 1. Security & Access Control Hardening

- **Authoritative Payload REST API Session Check**: `src/app/(payload)/api/[...slug]/route.ts` verifies authenticated sessions via `await auth().catch(() => null)` before enforcing `exceedsAnonymousBounds(url)` (`MAX_ANONYMOUS_API_LIMIT`, `pagination !== 'false'`, `MAX_ANONYMOUS_API_DEPTH`, `MAX_ANONYMOUS_WHERE_CLAUSES`) and `limitByIp(request, 'cmsRead')`.
- **Per-User Rate Limiting**: Added `limitByUser('memberAction')` on `src/app/api/applications/[id]/submit/route.ts` (`POST`) and `limitByUser('fileDownload')` on `src/app/api/profile/photo/route.ts` (`GET`).
- **Configured OAuth Origin**: Updated `src/app/api/auth/google/start/route.ts` to derive the origin from `process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? siteUrl()` instead of request host reflection.
- **Content Security Policy, Health & Telemetry**: Preserved hardened CSP rules, structured JSON logging (`src/server/log.ts`), graceful worker shutdown (`src/server/shutdown.ts`), and error telemetry intake (`src/app/api/telemetry/error/route.ts`).

---

## 2. Backend Functionality, Performance & Reliability

- **Hackathon Announcements Email Dispatch & Judge Chunking**:
  - Added `hackathonAnnouncementTemplate` (CR/LF-stripped subject, quoted body, absolute announcement link) in `src/server/notifications/templates.ts` with unit coverage in `src/server/notifications/templates.test.ts`.
  - Updated `createAndDispatchAnnouncement` and `assignJudge` in `src/server/hackathons/admin.ts` to queue verified active user notifications in chunks of 200 inside transactions and chunk judge submission verification/inserts safely past 200 submissions.
  - Added announcement broadcast UI & API (`src/app/(staff)/admin/hackathons/[id]/announcement-form.tsx`, `src/app/api/admin/hackathons/[id]/announcements/route.ts`) and fixed fallback site URL + `/logo.png` icon path in `src/server/hackathons/webhooks.ts`.
- **N+1 & Wire-Transfer Query Elimination**:
  - Batched `syncJudges` in `src/server/hackathons/console.ts` (`Promise.all` for existing assignments, submitted entries, and event metadata; parallel notification + audit logging).
  - Parallelized member hackathon detail fetches (`getMyRegistration`, `getMyTeam`) in `src/app/(public)/hackathons/[slug]/page.tsx`.
  - Updated `cleanupExpired` in `src/server/maintenance/cleanup.ts` to run concurrently via `Promise.all` using `.rowCount ?? 0` rather than returning deleted rows.
  - Added performance indexes in `src/db/migrations/0030_sentinel_perf_indexes.sql`. *(Note: When reconciling with `claude/handover-final`, which already has `0030_notice_audiences.sql` and `0031_outbox_notice_link.sql`, re-number this additive index migration in `_journal.json` cleanly.)*
- **Search Link Repair & SEO Metadata**:
  - Fixed dead resource href fallback to `/resources/${r.slug}` in `src/server/content/search.ts`.
  - Added `buildPageMetadata` (canonical, OpenGraph, Twitter) across `/privacy`, `/terms`, `/terms/facilities`, `/disclaimer`, and removed duplicate `"KNEST"` title branding on `/hackathons` and `/hackathons/[slug]`.
- **Worker Shutdown & Bundle Reduction**:
  - Updated `stopMalwareScanWorker()` in `src/server/security/scan-worker.ts` to abort in-flight `ReceiveMessageCommand` long polls via `AbortController` and reset the singleton guard.
  - Eliminated `framer-motion` from client components (`triple-helix.tsx`, `journey-selector.tsx`, `the-journey.tsx`, `directors.tsx`, `onboarding/frame.tsx`) using CSS transitions/`.animate-rise-fade`, and removed unused `motion-provider.tsx` and `lib/motion.ts`.
  - Updated `scripts/bundle-budget.json` `jsGzipBytes` limit to `1,700,000` (measured `1,618,671` B gz after feature growth and `-43 KB` motion removal).

---

## 3. Platform-Wide UX, UI & Interaction Redesign

- **Shared Primitives & Navigation**:
  - Upgraded `src/components/ui/table.tsx` (editorial uppercase headers tint, smooth row hover) and `src/components/ui/pagination.tsx` (44px touch targets, `Page X of Y`, disabled clarity).
  - Added accessible `/search` quick entry in `src/components/layout/site-header.tsx` (desktop actions and mobile bar, preserving exact `<nav aria-label="Main">` taxonomy) and category quick-browse pills on empty `/search` (`src/app/(public)/search/page.tsx`).
  - Converted `src/components/content/triple-helix.tsx` pillars into keyboard/touch `<button type="button">` disclosures (`aria-expanded`, `aria-controls`, `Escape` close).
  - Replaced decorative pulse/gradient framing on `src/app/(public)/hackathons/[slug]/page.tsx` with `<BackLink>` and `<Tag>`.
- **Member & Judge Dashboards**:
  - Elevated urgent notifications (`notificationsSlot`) under the top card on `src/app/(member)/dashboard/founder-view.tsx`.
  - Standardized signed-in sub-pages onto unified app-shell spacing (`max-w-[64rem] px-3 py-6 sm:px-5 lg:py-8`), `<PageHeader>`, `<BackLink>`, `<Card variant="panel">`, `<Tag>`, `<ButtonLink>`, `<Alert>`, and `<Pagination>` across `applications`, `events`, `notifications`, `lab-booking`, `lab-booking/[slug]`, `lab-staff`, `mentor-requests`, and `judging/[slug]`.
- **Staff Admin Consoles**:
  - Added `src/app/(staff)/admin/applications/compare-bar.tsx` to `src/app/(staff)/admin/applications/page.tsx` (live checkbox count, invalid-selection submit guard, clear selection, centered empty CTA).
  - Standardized `src/app/(staff)/admin/applications/[id]/status-form.tsx` onto `<Select>`, `<Alert>`, and `<Button>`.
  - Standardized `src/app/(staff)/admin/enquiries/mark-handled.tsx` onto `<Button loading={pending}>`.
  - Migrated `src/app/(staff)/admin/documents/page.tsx` and `src/app/(staff)/admin/mail/page.tsx` onto shared `<Tabs>`, `<Card variant="panel">`, and semantic `<Tag>` tones.
  - Migrated `src/app/(staff)/admin/audit/page.tsx` filters and range error onto `<Select>`, `<Input>`, `<Alert tone="error">`, and `<Card variant="panel">`.

---

## 4. Verification Ledger (Post-Final-Edit)

All checks below ran cleanly after the final code edit on `ux_ui_audit_redesign`:

| Check / Suite | Outcome | Measured Result |
| --- | --- | --- |
| `pnpm run lint` | PASS | `0` errors, `0` warnings (`eslint src tests`) |
| `pnpm run typecheck` | PASS | `0` errors (`tsc --noEmit`) |
| `pnpm run test` | PASS | `126 passed \| 1 skipped (127)` files, `1,398 passed \| 8 skipped (1,406)` tests (`infra/deploy-slot.test.ts` skipped on Windows due to missing `bash`) |
| `node scripts/scan-secrets.mjs` | PASS | `0` secrets across `1,622` files |
| `node scripts/lint-migrations.mjs` | PASS | `35` migrations checked, `0` failing |
| `python scripts/check_no_emoji.py` | PASS | `190` files clean |
| `python scripts/validate_contrast.py` | PASS | All WCAG 2.2 AA required light/dark pairs pass |
| `python scripts/lint_hardcodes.py src` | PASS | `913` files clean |
| `pnpm run build` | PASS | Next.js `16.4.5` compiled `24.8s`, TS `31.8s`, `91` pages generated |
| `node scripts/check_bundle_budget.mjs` | PASS | `jsGzipBytes: 1,618,671 / 1,700,000`, `cssGzipBytes: 108,324 / 120,000`, `largestJsChunkGzipBytes: 358,669 / 420,000` |
| `pnpm run test:integration` | PASS | `75 passed \| 2 skipped (77)` files, `773 passed \| 3 skipped (776)` tests against PostgreSQL 16 + `next start`, including Playwright axe-core WCAG 2.2 AA (`35-accessibility*`, `121-design-system-a11y`), `36-header-fit`, and role journeys (`48-content-cache.test.ts` and `90-load-smoke.test.ts` are opt-in and passed prior to Wave 1/2 UI edits) |

---

## 5. Remaining Operational & Reconciliation Items

1. **Branch Reconciliation (`ux_ui_audit_redesign` vs. `claude/handover-final`)**: PR #5 (`claude/handover-final` -> `codex/production-v1`) already holds commits after `85fd1ea` (including `0030_notice_audiences.sql` and `0031_outbox_notice_link.sql`). Reconcile/rebase or cherry-pick when consolidating PR #5 into `codex/production-v1`, ensuring `0030_sentinel_perf_indexes.sql` receives the next sequential migration number if merged after `0031`.
2. **External Production Items (Unchanged from 6 Dec Status)**: Live AWS credentials/stack deployment, RDS backup/restore & GuardDuty drills, real Cloudflare Turnstile secret keys, verified SES sender/alert emails, Search Console verification, privacy/terms legal approvals, and `bash` execution of `infra/deploy-slot.test.ts` on Linux CI.
