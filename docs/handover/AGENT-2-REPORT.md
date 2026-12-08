# Agent 2 report: member, mentor, faculty and Community journeys

Branch `worktree-agent-a6fdcc57112f7a3de`, based on `458a1a6` (`claude/handover-final`). Nothing pushed or deployed. Migration 0019 is mine.

## Built

| Item | What changed |
|---|---|
| PM-01 journey strip | One mapping for all seven stored stages in `src/lib/journey.ts`; the student dashboard uses it. A unit test iterates the enum. |
| PM-03 mentor pipeline | Finishing mentor onboarding sets `users.mentor_review_status='pending'` and puts one line in the enquiries inbox (topic mentor). The mentor sees an honest "Your profile is with the team" view with steps, their answers and next actions (`mentor-pending.tsx`). Recommendation copy no longer says "Complete profile". |
| PM-04 mentor requests | `mentor_requests` table, API `/api/mentors/requests` (+ `[id]`), server module `src/server/mentors/requests.ts`. The public mentor page offers: sign in, ask, "already asked", or "ask the KNEST team" (when the profile has no linked vetted account). Mentor is notified; staff get an enquiries row on request and on acceptance (to arrange the introduction); requester notified of the answer. 14-day expiry, 3 open per member, 10 per mentor, 5 per day. Page `/dashboard/mentor-requests` (both sides), requests card on founder and (when non-empty) student dashboards, count and list on the mentor dashboard. |
| PM-17 vetting flag | `getMentorStanding`/`isVettedMentor` (`src/server/mentors/standing.ts`): vetted = status `approved` OR a published Mentors profile linked by `userId`. Mentor dashboard chrome, greeting and Community card role label only for vetted mentors. `reviewMentor(userId,'approved'\|'declined')` and `countMentorsAwaitingReview()` in `src/server/mentors/review.ts` are the ready-made primitives for agent 1's staff screen (area `mentors`, audit row, notification). |
| PM-08 faculty | `faculty` added to `platform_role`; onboarding option; own dashboard (`faculty-view.tsx`: refer a team, offer to mentor, host a session, list of what they sent and whether handled). `other` uses the same view. New enquiry topic `referral`. |
| PM-10 KIIT affiliation | `users.affiliation` (`kiit_verified`/`self_declared`/`external`), backfilled in the migration from verified kiit.ac.in addresses; synced on dashboard, account and onboarding completion; self-declare card on the account page; `setMemberAffiliation` (super admin, audited) for staff. Never blocks anything. |
| PM-11 claims | Founder dashboard, student dashboard, hackathons list and detail pages rewritten to what is true (no investor intros, seed capital, badge, committee composition, schedule, Discord claims). Banned phrases added to `src/content-integrity.test.ts`. |
| PM-14 | Public header: Mentors added, Contact link for visitors (desktop and mobile); Resources dropped from the header (still in the footer). |
| PM-18 | `recommend(role, stage, {community})`: idea and validation stages get "find people to build with" reason plus a second button, only when `FEATURE_COMMUNITY` is on. |
| Hackathons | Anonymous visitors get sign in or sign up instead of a dead register button; closed or finished hackathons say so with next actions; a Results panel (winner broadcasts, judging state, gallery link); lab button only when lab booking is on; empty list has a real next action. |
| Community | Consent withdrawal closes accepted conversations (`consent_withdrawn`) and withdraws waiting intros, with a confirm step in the UI. Retention job `src/server/community/retention.ts` + `pnpm community:retention [--apply]`, periods from `COMMUNITY_MESSAGE_RETENTION_MONTHS` (12) and `COMMUNITY_REPORT_RETENTION_MONTHS` (24), invalid values fall back to the default. Privacy notice draft component and page `/dashboard/community/privacy`, bannered "Draft, pending counsel approval". Tester items still open from the 3 December report fixed: D11 (error clears when 18+ is ticked), D12 (visible "saved"). D1, D2, D14 were already fixed in code. Report, strike and moderation flow reviewed and found complete. |

## Flag wiring

Turning Community on is the CFN parameter `FeatureCommunity=true` only: `infra/cfn/app.yaml` writes it to SSM and `FEATURE_COMMUNITY` in the env file; every community page, route and nav entry already checks `isCommunityEnabled()`. The retention periods have defaults and need no stack change.

## Files (main ones)

`src/db/migrations/0019_member_journeys.sql` (+ snapshot, journal), `src/db/schema/{enums,users,mentor-requests,community,enquiries}.ts`, `src/lib/{journey,affiliation}.ts`, `src/lib/mentors/{requests,standing}.ts`, `src/lib/community/retention.ts`, `src/server/mentors/*`, `src/server/members/affiliation.ts`, `src/server/enquiries/mine.ts`, `src/server/community/{retention,service,directory}.ts`, `src/app/(member)/dashboard/{page,student-view,founder-view,mentor-view,mentor-pending,faculty-view,mentor-requests*,account/affiliation-card}.tsx`, `src/app/(public)/mentors/[slug]/*`, `src/app/(public)/hackathons/**`, `src/app/api/mentors/**`, `src/app/api/profile/affiliation`, `src/components/community/{privacy-notice,card-switch,join-flow,profile-editor}.tsx`, `src/components/layout/site-header.tsx`, `scripts/community-retention.ts`, `docs/community/LAUNCH-CHECKLIST.md`.

## Tests

- Unit: `src/lib/member-journeys.test.ts` (journey, affiliation, request rules, retention config), `src/components/community/privacy-notice.test.ts`, extended `recommend.test.ts` and `content-integrity.test.ts`. Run with `vitest --maxWorkers=1`: onboarding, community component, journeys, features, migration-safety, content-integrity, no-emoji files all pass.
- Integration (files 100 to 104): `100-mentor-requests`, `101-mentor-vetting`, `102-community-consent-retention`, `103-affiliation-faculty`, `104-community-card-roles`. See result line at the end of this file.
- `tsc --noEmit` clean after the main change set.

## Not completed, and why

- Staff screens (members affiliation column and filter, mentor review queue/approve button, enquiries routing to mentor_manager) are agent 1's; only the server primitives exist here.
- A mentor approved by status but with no published CMS profile has no public page, so cannot receive requests; the dashboard says the page is being prepared. A mentor published in the CMS but with no status shows as plain "Member" on Community cards until staff set `approved` (SQL cannot see the CMS).
- Retention is not scheduled (no scheduler exists in infra, which I may not touch). Run the CLI from the migrate image or add an EventBridge task.
- Community eligibility by affiliation is not enforced (owner question open); the data is recorded.
- No browser or axe run (host constraints); new screens use shared components, tokens, labelled controls, live regions and loading/error files, but need the axe gate in CI.
- Hackathon results show winner broadcasts only; there is no public ranked leaderboard by design (scores stay organiser-only until announced).
- `next build`, full integration suite and eslint over the whole repo were not run, as instructed.

## Owner decisions still needed before flipping FEATURE_COMMUNITY

1. Named moderator rota and response target.
2. Counsel sign-off on 18+ self-confirmation.
3. Counsel sign-off on retention numbers (12 and 24 months proposed), then set the env values and schedule `pnpm community:retention --apply`.
4. Counsel approval of the privacy notice wording; then set `COMMUNITY_PRIVACY_NOTICE_APPROVED` true and update the site privacy page (HD-06).
5. Strike policy numbers (3 strikes, 7 days) and whether a message report counts.
6. Confirm that withdrawing the card should close conversations (now built that way).
7. Whether Community should require KIIT affiliation (data is now available).
8. Optional: email for intros and messages (not built).

## Results

- tsc --noEmit: clean. eslint on all touched directories and test files: 0 errors.
- Integration 100 to 104 (real Postgres, migrations from zero including 0019): 5 files passed, 32 tests passed.
- Unit files listed above: all passed.
- Not run: next build, full integration suite, axe, browser walk.
