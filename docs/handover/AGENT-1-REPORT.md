# Agent 1 report: applicant journey and staff review console

Branch `worktree-agent-a8630854b23c1b02e`, based on `458a1a6` (`claude/handover-final`). Small commits, none pushed. No migration, no schema edit, no change to the areas the brief put out of bounds.

Note for the lead: the worktree was created at `aa725f4` (an old containment commit), not `458a1a6`. I reset it to `458a1a6` before starting. `node_modules` in this worktree is a junction to the `platform-handover-prep-6eb303` worktree; it is untracked and ignored.

## What was built

### Applicant side
- **Decision message and next steps (PM-02).** Staff write an optional "Message to the applicant" beside the internal note when changing status. The status form pre-fills it with standard wording per decision (editable, clearable). The message is stored in the status-change audit row (`after.applicantMessage`), included in the in-app notification body and the e-mail, and shown on the applicant's application page under "What happens next", with standing next steps per status and a button where one applies (accepted: founder dashboard; rejected and waitlisted: programs). The e-mail subject stays neutral. The internal note never reaches the applicant. The dashboard's "check your onboarding schedule" sentence, which the product could not back, is replaced.
- **Accepted student becomes a founder (PM-13).** The accepted application page offers "Switch to the founder view". It runs only on the applicant's own accepted application, changes only `student` or `other` roles, is audited (`founder_view_chosen`) and is idempotent. Never silent.
- **Notify me (PM-12).** Closed, in-progress and opening-soon programs now show a real capture: one button for a signed-in member, name and e-mail for a visitor, with the same Turnstile check and per-address limit as the contact form. Stored as an enquiry on the `program` topic with a `[notify-me:<slug>]` marker (no new table), once per person and program. The control then says "We will email <address> when this program opens."
- **Staff list of waiting people.** New `/admin/interest` ("Program interest"), grouped by program, with a CSV per program (audited).

### Staff console
- **Reviewer sees the applicant (PM-05).** Profile card on the application detail: name, e-mail (verified or not), role, stage, school, graduation year, member since, earlier submitted applications, LinkedIn and website (http and https only), bio.
- **CSV export of applications (PM-06).** `GET /api/admin/applications/export`, same filters as the queue, `super_admin` and `program_manager` only, audited (`applications_exported`, with filters and row count), formula-neutralised (`src/lib/csv.ts`), `no-store`. The queue screen shows the button only to those roles.
- **Side-by-side comparison.** Tick two applications in the queue, "Compare two selected" opens `/admin/applications/compare`. Same program only; says why when it cannot compare.
- **Event rosters and attendance (PM-09).** New `/admin/events` (list with registered and attended counts) and `/admin/events/[id]` (roster, per-person Attended toggle with `aria-pressed`, CSV, audited). New area `events` (content_admin, program_manager, super_admin).
- **Members list (PM-15).** Columns: member, role and stage, school, joined, last active, status. Filters: role, stage, school, verified, staff only, deactivated only, search. CSV export (super admin, audited). Replaces the heavy card rows with the shared `Table`.
- **Reason on deactivate and role change.** Entered in the dialog (required in the UI for deactivation and role change, optional for reactivation) and written to the audit row as `after.reason` (max 500 characters). The role select now opens the confirmation directly (the separate "Apply role" button is gone), and the Deactivate trigger is the danger variant.
- **Erase member data UI.** "Erase data" on non-staff rows opens a dialog that requires typing the member's e-mail, with a checkbox for the existing `scrubApplicationContent` option, and calls the existing anonymise route. Super admin only (the whole screen is).
- **Audit trail.** Filters: who (actors on record), action, record type, from and to dates (India time, whole days; an end before the start is reported). CSV export (super admin; the export is itself audited).
- **Document-screening queue.** New `/admin/documents`: "Rejected" (infected, unscannable, scan_error, drafts included) and "Waiting too long" (pending over 15 minutes) with file, applicant, program, scanner result, threat name and reasons (staff only). Action "Ask for a new upload" sends the applicant a plain-words notification and e-mail (no threat name) and is audited. New area `documents` (program_manager, super_admin).
- **Shared `ConfirmDialog`** (`src/components/ui/confirm-dialog.tsx`, exported from `ui/index.ts`): native `<dialog>` with `showModal()`, focus trap by the browser, Escape and backdrop close, focus returned to the opener, optional reason field, optional typed confirmation, pending state shows a spinner at full strength (loading is not disabled). Now used by: member actions (role, deactivate, erase), the application status form (accepted and rejected), the lab department remove (replaces `window.confirm`), the document screening action. The two remaining `confirm()` calls are in the hackathons code, which was out of bounds.
- **Navigation.** Staff nav gains Events, Document screening and Program interest, each shown only to roles that may open it, with icons.

### Guard pattern
Each new screen has a segment `layout.tsx` calling `requireAdminArea(area)` (a real 404 for other roles and members), and each new API route calls `requireStaffOrThrow(area)` through its server function (401 visitor, 403 wrong role). New areas in `src/server/auth/roles.ts`: `events`, `interest`, `documents`.

## Files

New: `src/lib/csv.ts`, `src/lib/humanize.ts`, `src/components/ui/confirm-dialog.tsx`, `src/components/staff/download-link.tsx`, `src/server/applications/decision-copy.ts`, `src/server/enquiries/notify.ts`, `src/server/events/roster.ts`, `src/server/security/screening-queue.ts`, `src/server/audit/range.ts`, `src/server/members/{filters,reason}.ts`, the pages under `src/app/(staff)/admin/{events,interest,documents,applications/compare}`, `applications/profile-card.tsx`, the applicant `next-steps.tsx` and `founder-switch.tsx`, `programs/[slug]/notify-me.tsx`, and routes under `src/app/api/admin/{applications/export,members/export,audit/export,events,interest,documents}`, `src/app/api/applications/[id]/founder`, `src/app/api/programs/[slug]/notify`.

Changed: `review.ts`, `review-constants.ts`, `validation.ts`, `actions.ts` (applications and members), `templates.ts`, `roles.ts`, `queries.ts` (members, audit), the admin layout and nav config, the members, audit, applications and application-detail pages, `member-actions.tsx`, `status-form.tsx`, `departments.tsx`, `apply-cta.tsx`, the applicant application page, `student-view.tsx`.

## Tests

Unit (run, all green): 39 files, 344 tests across `src/lib`, `src/components/ui`, `src/server/{applications,audit,enquiries,members,notifications}` and `roles.test.ts`. New: `csv.test.ts`, `confirm-dialog.test.ts`, `decision-copy.test.ts`, `notify.test.ts`, `range.test.ts`, `filters.test.ts`, plus extra cases in `roles.test.ts`.

Integration, written but **not run** (they need the build and the database, which the lead runs), in `tests/integration/`:
- `91-applicant-decisions` message reaches audit, notification, e-mail and page while the internal note does not; founder switch rules.
- `92-program-notify-me` route refusals, staff list, CSV, audit, role guard.
- `93-review-tools` profile card, unsafe link not rendered, export role guard, filter, formula neutralisation, audit, compare.
- `94-event-roster` guard, roster, attendance toggle and audit, CSV.
- `95-members-console` filters, export, reasons in audit, erase confirmation.
- `96-audit-filters` actor and IST date filters, export, guard.
- `97-document-screening` queue tabs, request-new-upload, no threat name to the applicant, guard.
- `98-staff-screen-guards` role matrix for every new screen and download, non-staff 404, navigation.

Other gates: `tsc --noEmit` and `eslint` on touched files clean; `check_no_emoji.py` and `lint_hardcodes.py` clean on the touched UI. `next build` and axe were not run (told not to). Please run axe on the new screens: members, audit, documents, events, interest, compare, and the three dialogs.

## Not done, and why

1. **"More info needed" decision.** There is no such value in the `application_status` enum and I may not add a migration. Staff can already attach a request for information as the message on any transition (for example "shortlisted" or "interview"). A real status needs an enum migration: add `more_info_needed` (a staff move out of `under_review`, back to `under_review` after the applicant answers).
2. **True re-scan of a document.** GuardDuty scans on object creation only, so a stored object cannot be re-scanned in place, and a safe local implementation is not possible. The queue offers "Ask for a new upload" instead. A genuine re-scan would copy the quarantine object to a new version and re-bind the row; that touches the AWS path and needs the hosted drill.
3. **Event attendance is stored in the audit trail**, not a column (no migration allowed). It is correct and audited, but a report that counts attendance across many events does a distinct-on over `audit_logs`. If PM-07 reports arrive, add a boolean (or timestamp) to `event_registrations` and backfill from the audit rows.
4. **"Last active" on members** is the newest session expiry minus the 30-day sign-in window. It is exact for sliding sessions and approximate if the window changes; a `last_seen_at` column would be exact.
5. **Reason is enforced in the dialog, not on the server.** The existing integration tests post deactivations and role changes without one, so the API treats it as optional and records it when present. Make it required in `setMemberActive` and `setStaffRole` once those tests are updated.
6. **Notify-me has no "send" action.** Staff download the list and write to the people; there is no one-click mail or "mark as notified". A subscription table and a publish hook is the later version (as the audit said).
7. **Wide tables.** The members table has seven columns and scrolls sideways inside its box on mid-width screens without an edge fade, because the `Table` primitive is outside my brief (composition rule 7). Cards are used under the `sm` breakpoint.
8. **Docs.** `STAFF-WALKTHROUGH.md`, `REFERENCE-ROUTES.md` and the user manual were not updated for the new screens.
9. **The founder card sits on the accepted application page only**, not also on the dashboard home, to stay out of `student-view.tsx` beyond the one false sentence.
