# QA register re-verification, 1 December 2026

Re-check of `docs/audit/2026-10-22/03-prioritized-bug-register.md` against branch `claude/handover-final` (`be66e6f` plus uncommitted work from another agent in lab-device, hackathons and mentors files, which this pass does not touch).

**Method and limits.** Each item was read against current source. **Update, later on 1 December:** the full integration suite (484 tests, including `49-ownership-regression`) and browser sweeps of 24 public routes and 12 signed-in roles have since run on the final code; see `docs/delivery/INVOICE-ACCEPTANCE-2026-12-01.md`. Individual items below are marked browser-verified only where stated. The 22 October sandbox runner was not used (it lives only in the main checkout); `pnpm dev:local` was used instead. "Source-verified" means a fix is present in code; it does not mean the journey was retested.

States: **Fixed in source** (code change present), **Fixed, tested** (plus an automated test), **Third-party** (lives in Payload's admin UI, not KNEST code), **Browser retest pending**.

| ID | Sev | State | Evidence |
|---|---|---|---|
| QA-004 | P1 | Fixed, tested | `confirmEmailVerification` requires a fresh owner-chosen password for unverified accounts, checks it before consuming the token, locks the row, and deletes all prior sessions; `loginWithPassword` rejects unverified users. Tests: `src/server/auth/actions.test.ts`, `tests/integration/49-ownership-regression.test.ts` (`49` passes on the final build). Google linking path preserved (`accounts` lookup). |
| QA-002 | P2 | Fixed, browser-verified | Arrow-key handling in `journey-selector.tsx` and `components/ui/option-list.tsx`. Playwright real keyboard on the homepage radio group (1 Dec 2026): ArrowDown, ArrowRight and ArrowUp move focus and selection, one tab stop, Tab leaves the group. Home and End are not handled (not required by the ARIA radio pattern). Other radio contexts not retested. |
| QA-005 | P2 | Fixed in source | Ref-based focus in `onboarding-flow.tsx`. |
| QA-007 | P2 | Fixed in source | Ref-based focus in `signup-form.tsx`. |
| QA-011 | P2 | Fixed in source (not read in detail) | Needs a read of `apply/[program]/application-form.tsx`. |
| QA-008 | P2 | Fixed in source | Resource list builds a destination for file-only items (`hasFile`). |
| QA-009 | P2 | Fixed in source | `ApplyCta` branches on closed and in-progress; deadline copy in program page compares against the deadline instant. |
| QA-010 | P2 | Fixed in source | Draft state surfaced in dashboard applications list. |
| QA-012 | P2 | Third-party | Payload `DateTime` and `Select` renderers. Unchanged by KNEST code. |
| QA-013 | P2 | Fixed in source | `audit-hooks.ts` records `cms.update` instead of `cms.unpublish` when a published base exists. No unit test seen. |
| QA-014 | P2 | Fixed in source | `endsAt` validator compares against `startsAt`. |
| QA-015 | P2 | Fixed in source | `registrationUrl` validator requires an absolute http(s) URL. |
| QA-017 | P2 | Browser retest pending | `narrative.tsx` has no section-key handling; toggle wiring is in `page.tsx` and was not traced. |
| QA-018 | P2 | Fixed in source | Duplicate and invalid key validation in `globals/homepage.ts`. |
| QA-019 | P2 | Fixed in source | `consentGiven` defaults false; read access `readConsentedTestimonials`. Save-time rejection of unconsented selection not confirmed. |
| QA-021 | P2 | Fixed in source | `page.tsx` passes `homepage.metrics` and `homepage.testimonials`. |
| QA-022 | P2 | Fixed in source | `founder-view.tsx` loads `getStartupForUser`. |
| QA-001 | P3 | Fixed in source | `field.tsx` links error then hint ids. `field.test.ts` passes. |
| QA-003 | P3 | Fixed in source | Choice persisted in `sessionStorage`. |
| QA-006 | P3 | Fixed in source | `not-found-page.tsx` no longer renders its own `<main>`. |
| QA-016 | P3 | Fixed, tested | `resultSummary` pluralizes the verb. |
| QA-020 | P3 | Third-party | Payload `UnauthorizedView`. |

## Commands run (this worktree, 1 December 2026)

- `npx tsc --noEmit` : clean.
- `npx vitest run --maxWorkers=1 src/components src/lib/result-summary src/payload src/server/auth src/server/applications` : 16 files, 122 tests passed.

## Not done

- No browser retest on desktop, mobile, keyboard or reduced motion.
- Integration suite, lint and build not run.
- Reviewer, admin, founder, mentor, investor, alumni, partner, enquiry and search journeys not walked.
- QA-011, QA-017 and QA-019 save-time behaviour need a closer read.
