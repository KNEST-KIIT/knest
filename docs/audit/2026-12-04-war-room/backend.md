# Backend audit, 2026-12-04 (war room)

Scope: `src/server`, `src/app/api`, `src/db/schema`, `src/db/migrations` (all, with 0015 to 0018 read in full), `src/instrumentation.ts`.
Method: read-only code reading. Nothing was built, run or tested. Every finding cites file:line and was confirmed by reading the code path; where a claim depends on runtime or deployment behaviour that was not observed, it says so.
Not re-raised: admin-guard claims (rejected earlier).

Paths are relative to `src/`. Line numbers are from the worktree at HEAD `51e4f74`.

## Summary

| Severity | Count | IDs |
|---|---|---|
| P0 | 0 | none found |
| P1 | 0 | none confirmed (BE-01 is P1 if the action id can be obtained, see note) |
| P2 | 10 | BE-01 to BE-10 |
| P3 | 14 | BE-11 to BE-24 |

What is already sound (checked, no finding): application submit/answer/upload serialise on a row lock (`server/applications/actions.ts:103-111,368`); event capacity under an advisory lock (`server/events/actions.ts:41-55`); lab overlap enforced by a gist exclusion constraint (`db/migrations/0010_lab_booking.sql:119`); staff-membership changes serialise on one advisory lock (`server/members/actions.ts:41,86`); email outbox claims with `FOR UPDATE SKIP LOCKED` (`server/email/outbox.ts:163-170`); verify/reset tokens are consumed inside the transaction that uses them (`server/auth/actions.ts:171-175,284-286`); community message send re-checks closure under a row lock (`server/community/connections.ts:308`); malware verdicts are conditional updates and safe to replay (`server/security/scan-processor.ts:255-266`); migration safety test enforces expand/contract (`db/migration-safety.test.ts`).

---

## P2

### BE-01 `listOpenTeams` returns every team's join code to any caller (public Server Action)
- Where: `server/hackathons/actions.ts:191-206` (file is `'use server'`, line 1); column `db/schema/hackathons.ts:183`; the page hides the code at `app/(public)/hackathons/[slug]/page.tsx:371-379` ("only the team sees it").
- Repro: invoke the `listOpenTeams(hackathonId)` action for any non-draft hackathon (no session needed; `isVisibleToCaller` only blocks drafts). The result is a Drizzle `findMany` with `with:` and no `columns:`, so each team row includes `joinCode`.
- Expected: join code is an invitation visible only to the team (the UI comment says so; the file header at line 36 says every export is a public endpoint and must decide for itself).
- Actual: all recruiting teams (default `lookingForMembers = true`, and nothing in the codebase ever sets it false: `grep lookingForMembers` finds only the filter at line 196) leak their codes. Any registered participant can then call `joinTeamByCode` (line 322) and fill or join any team up to `maxTeamSize`. The UI hiding is not the control.
- Note on severity: P2 because calling the action directly needs its action id (build-specific, not guessable but present in client bundles for sibling actions of the same module). Treat as P1 if the action ids are considered discoverable.
- Fix: add `columns` to the teams query excluding `joinCode` (and select only needed user columns); return the code only from `getMyTeam`. Add a leader-only action to toggle `lookingForMembers` and to rotate the code.
- Verify: unit test that `listOpenTeams` result objects have no `joinCode` key; integration test as a non-member.

### BE-02 Upload size cap is bypassed when `Content-Length` is absent (chunked requests)
- Where: `app/api/applications/[id]/documents/route.ts:26-31`, `app/api/profile/photo/route.ts:37-41`; same shape at `app/api/analytics/track/route.ts:23,36-37` (body read, then length checked).
- Repro: authenticated POST with `Transfer-Encoding: chunked` and a multi-hundred-MB multipart body. `Number(request.headers.get('content-length'))` is `Number(null) = 0`, so `Number.isFinite(declared) && declared > MAX` is false and `request.formData()` buffers the whole body before the `file.size` check at line 40/44 runs.
- Expected: reject or cap bodies of unknown length before buffering (the comment at line 18 says that is the intent).
- Actual: a signed-in user (upload and photo routes are per-user rate limited, not size limited at the app layer) can force large allocations in the single web process. Whether the load balancer or Next body limit stops it first was not observed.
- Fix: treat a missing or non-numeric `content-length` as 411/413 for these routes, or stream with a byte counter that aborts at `MAX + overhead`. Confirm the ALB/Next `serverActions`/proxy body limit as a second layer.
- Verify: route test posting a stream without content-length expects 413 and memory stays flat.

### BE-03 Activated-builders count passes an unbounded id list as bind parameters
- Where: `server/analytics/funnel.ts:35-56`.
- Repro: when more than about 65,535 distinct users have an `application_start`, `event_register` or `startup_view` event, the second query binds one parameter per id.
- Expected: one aggregate in SQL.
- Actual: all distinct user ids are pulled into Node memory, then `inArray(users.id, activatedUserIds)` exceeds the Postgres 65,535 parameter limit and the admin overview throws. Before that it is a full scan of `analytics_events` on every overview load (no `created_at` or `(event, user_id)` index, `db/schema/analytics.ts:36-39`).
- Fix: `SELECT count(*) FROM users u WHERE onboarding_completed_at IS NOT NULL AND journey_stage IS NOT NULL AND EXISTS (SELECT 1 FROM analytics_events e WHERE e.user_id = u.id AND e.event = ANY(...))`; add index `(event, user_id)`.
- Verify: seed 70k users and call `getActivatedBuildersCount`; explain shows an index-only semi-join.

### BE-04 Block then unblock (or a message report) closes a connection forever
- Where: `server/community/service.ts:603-606` (block sets `closedAt`, status stays `accepted`); `server/community/connections.ts:74` (re-intro refused: "already connected"); `connections.ts:298` (send refused: closed); report path `service.ts:577-582`. No code clears `closedAt` or `closedReason` (grep).
- Repro: A and B connect. A blocks B, then unblocks B (`service.ts:615`).
- Expected: unblock reopens the thread or allows a fresh intro.
- Actual: the pair is stuck in `accepted` + `closed`: they can neither message nor send a new intro, and the unique pair index (`0018_community_cofounder.sql` `community_connections_pair_idx`) forbids a second row. Only anonymisation deletes the row.
- Fix: on unblock, if `closedReason = 'blocked'` and no other block remains, clear `closedAt/closedReason` (or set status `withdrawn` so a new intro is possible). Keep `reported` closures staff-controlled.
- Verify: service test: block, unblock, send message succeeds (or re-intro succeeds).

### BE-05 Earlier messages in a thread are unreachable
- Where: `server/community/connections.ts:268-273`. Without a cursor it returns the latest `MESSAGE_LIMITS.pageSize` (50, `lib/community/cofounder.ts:152`) newest-first then reverses; a cursor only fetches newer rows. There is no `before` direction, and the route exposes only `after`.
- Repro: a conversation with more than 50 messages; open it.
- Expected: scroll back to older messages.
- Actual: messages 1..N-50 can never be read through the API.
- Fix: add a `before` cursor (mirror `listPosts`, `service.ts:264-274`) and a "load earlier" control.
- Verify: test with 120 messages pages back to the first.

### BE-06 `event_registrations` has no index on `event_id`
- Where: `db/schema/events.ts:34-36` only has unique `(user_id, event_id)`. Queries filtered by event alone: capacity count `server/events/actions.ts:44-47`, public page count `events/actions.ts:99-105` (called at `app/(public)/events/[slug]/page.tsx:38`).
- Repro: grow the table; each event page view and each capacity-limited registration seq-scans it (the latter while holding the per-event advisory lock, lengthening the critical section).
- Fix: `CREATE INDEX event_registrations_event_idx ON app.event_registrations(event_id)` (additive migration, `CONCURRENTLY` if the table is large).
- Verify: EXPLAIN on `count(*) WHERE event_id = $1` uses the index.

### BE-07 Submission draft save can land after submit (lost freeze)
- Where: `server/hackathons/actions.ts:560-600` reads `existing.status` at 569-576, then updates by id with no status guard (598); `submitProject` flips status at 650-654, also with no guard. No transaction or lock on either.
- Repro: two members of one team, one pressing Submit while the other saves a draft (or one user double-submits from two tabs): the draft update commits after the submit update.
- Expected: once `submitted`, the payload is frozen (the earlier check says so).
- Actual: the submitted project's title, repo and demo URLs can change after submission, with `updatedAt` moving past `submittedAt`. Also a concurrent first save can hit unique `(hackathon_id, team_id)` (`db/schema/hackathons.ts:288`) as an unhandled 23505 at line 600 (500).
- Fix: `UPDATE ... WHERE id = $1 AND status = 'draft'` and check affected rows; use `INSERT ... ON CONFLICT (hackathon_id, team_id) DO UPDATE ... WHERE status = 'draft'`; the same status guard in `submitProject`.
- Verify: concurrent test (Promise.all of save and submit) never leaves post-submit edits.

### BE-08 Hackathon webhook secrets are stored in plaintext, contrary to the schema comment
- Where: comment `db/schema/hackathons.ts:110` ("Stored encrypted at rest"); write `server/hackathons/admin.ts:124-125` stores `discordWebhookUrl` and `telegramBotToken` as typed; read `server/hackathons/webhooks.ts:109-110,129,153` uses them directly.
- Actual: bearer secrets (a Discord webhook URL lets anyone post as the bot; a Telegram bot token controls the bot) sit in plaintext in `app.hackathon_events`, so they appear in DB backups, snapshots and any SQL read access. (Public reads exclude them: `server/hackathons/actions.ts:100-102`.)
- Fix: encrypt with an application key (AES-GCM, key from the secrets store) on write and decrypt at dispatch, or move the secrets to Secrets Manager keyed by hackathon id. Correct the comment either way.
- Verify: DB dump shows ciphertext; dispatch still works.

### BE-09 Anonymisation leaves the person's email address in `email_outbox`, which is never purged
- Where: `server/members/anonymise.ts` has no reference to `emailOutbox` (grep over `server/members` and `server/maintenance` returns nothing); outbox rows keep `to_address` and `subject` forever (`db/schema/email-outbox.ts:19-30`); `server/maintenance/cleanup.ts:16-22` purges only sessions, tokens and rate limits. Sent and expired rows blank only `body` (`outbox.ts:69-70,274`).
- Repro: sign up, receive mail, get anonymised. `SELECT to_address FROM app.email_outbox` still returns the real address.
- Expected: the file header (`anonymise.ts:38-49`) promises "nothing left that identifies the person".
- Actual: real address retained indefinitely (also true for ordinary rows), and dead rows keep a live reset or verify link body for 7 days (`outbox.ts:155-157`).
- Fix: in the anonymise transaction, `UPDATE email_outbox SET to_address = anonymised, subject = '', body = '' WHERE lower(to_address) = lower(<old email>)`; add a retention step in `cleanupExpired` that deletes `sent/expired/dead` rows older than e.g. 30 days.
- Verify: test anonymise then query outbox for the old address.

### BE-10 Public gallery and team listings are unbounded and load every vote and member row
- Where: `server/hackathons/actions.ts:663-700` (no `limit`; nested `members` and `communityVotes: { columns: { id: true } }` at 682 loads one row per vote just to count); `listOpenTeams` 191-206 (no limit); `server/events/actions.ts:107-119` (all of a user's registrations, then one CMS `getEventById` per row, an N+1 over the Payload API).
- Repro: a hackathon with 300 submissions and thousands of votes; load the public page. Also called by anonymous visitors.
- Expected: bounded pages and aggregate counts.
- Actual: row count scales with votes and members; per-request cost grows with popularity of the event.
- Fix: paginate (keyset on `submitted_at, id`), compute `count(*)` per submission in SQL, batch `getEventsByIds` like `getProgramTitlesByIds` (`applications/actions.ts:431`).
- Verify: query count and rows returned stay constant as votes grow.

---

## P3

### BE-11 Reply notification de-duplication is check-then-insert without a lock
- `server/community/service.ts:380-394`: "one unread notice per thread" reads `notifications` then inserts, in READ COMMITTED, with no row lock. Two simultaneous replies by different members both see none and both insert. (Message notices are safe: `connections.ts:308` holds the connection row lock.)
- Fix: partial unique index on `notifications (user_id, type, href) WHERE read_at IS NULL AND type IN ('community_reply','community_message')` plus `ON CONFLICT DO NOTHING`. Verify with a concurrent test.

### BE-12 Strike count is a read-modify-write
- `server/community/moderation.ts:164`: `patch.strikeCount = targetState.strikeCount + 1` from a value read at line 137 without locking the member row. Two moderators acting on two reports against one member can lose a strike and skip the auto-suspend at `AUTO_RESTRICT_AT_STRIKES`.
- Fix: `strike_count = strike_count + 1 RETURNING strike_count`, or lock the member-state row `FOR UPDATE`.

### BE-13 Anonymise deletes verification tokens with an unescaped LIKE
- `server/members/anonymise.ts:106`: `like(identifier, '%:' + email)`. `_` and `%` in an address are wildcards, so `a_b@x.com` also matches `aXb@x.com`'s pending token, and `%:` prefix matching could hit another purpose. Impact is a forced re-request for another user, not exposure.
- Fix: delete with `inArray(identifier, [scopedIdentifier('verify-email', email), scopedIdentifier('reset-password', email)])` using the helper in `server/auth/tokens.ts`.

### BE-14 Notification email is sent after commit with no durable link to the commit
- `server/applications/actions.ts:404 vs 416`, `server/applications/review.ts:201 vs 208`, `server/labs/service.ts:299 vs 303` (and 120-123 for batches): the in-app row commits in the transaction, the email is queued afterwards via `sendEmail` (durable outbox). A crash or deploy between commit and `sendNotificationEmail` loses the email while the in-app row exists. The reverse is documented at `server/email/outbox.ts:66-69`: if `markSent` fails twice the message is resent after the 2 minute lease (duplicate email).
- Fix: insert the `email_outbox` row inside the same transaction (give `sendDurably` a `tx` parameter) and let the worker do the first send; add an idempotency key column (unique) to the outbox so retries cannot duplicate.

### BE-15 Outbox maintenance does needless writes and nothing ever deletes rows
- `server/email/outbox.ts:155-157` runs on every 30 second tick and updates every dead row older than 7 days (including ones already blank), so the work grows with the dead set. No purge of sent, expired or dead rows exists (see BE-09). Fix: add `AND body <> ''` to that update and add the retention delete.

### BE-16 Error and status shapes are inconsistent across API routes
- Community routes return `{ error, code }` with `Retry-After` on 429 (`server/community/http.ts:187-191`). Rate-limit helper returns `{ error }` only, no code, no `Retry-After` (`server/security/route-limits.ts:7,14,26`). Other routes return `{ error }` with 400 for both validation and state errors (for example `app/api/events/[id]/register/route.ts:17`, `notifications/[id]/read/route.ts:15`), `/api/enquiries` returns its own 429 text (`app/api/enquiries/route.ts:9`), analytics returns 204 for limits by design (`analytics/track/route.ts:28`). Validation uses zod in only some modules (`grep "from 'zod'"`: applications, auth, enquiries, labs, onboarding), hand-rolled casts elsewhere (community `service.ts:98,339,475`, hackathons `actions.ts`).
- Fix: one `{ error, code, fieldErrors? }` envelope and one `rateLimited()` helper with `Retry-After`; zod at the route boundary for community and hackathon inputs.

### BE-17 Some routes can answer with a non-JSON 500 when the database hiccups
- `limitByUser` (a DB call) runs before the `try` in `app/api/events/[id]/register/route.ts:11`, `unregister/route.ts:11`, `notifications/[id]/read/route.ts:9`, `admin/members/[id]/anonymise/route.ts:14`; `app/api/enquiries/route.ts:8-18` and `app/api/profile/photo/route.ts:29-61` have no `try` at all. A pool timeout there bypasses `unexpectedError` (`server/http/errors.ts:340`), so the client gets Next's HTML error instead of JSON 503.
- Fix: wrap the whole handler body in the shared error boundary (like `communityRoute`, `community/http.ts:197-212`).

### BE-18 Event id validation accepts out-of-range integers
- `app/api/events/[id]/register/route.ts:9-10` and `unregister/route.ts:9-10`: `Number.isInteger` accepts 0, negatives and 1e10. Register is saved by `getEventById` returning null; unregister goes straight to `DELETE ... WHERE event_id = $n` (`server/events/actions.ts:84-86`), where a value above 2,147,483,647 raises Postgres 22003 and returns 500.
- Fix: `Number.isSafeInteger(n) && n > 0 && n <= 2147483647`.

### BE-19 Missing indexes on foreign keys and hot filters
Each is additive. Cost today is small; they matter for cascades, `anonymise` and listing at scale.
- `community_posts.parent_id` (FK cascade, `0017_community.sql`), `community_reactions.user_id` (PK leads with `post_id`; `anonymise.ts:121` filters by user), `community_reports.reporter_id / target_user_id / handled_by` (only an open-status partial unique index exists; `anonymise.ts:128-129`), `community_messages.sender_id`.
- `audit_logs.actor_user_id` (restrict FK, no index) and `audit_logs.created_at` (the viewer orders by it and offset-paginates, `server/audit/queries.ts:25-41`).
- `notifications (user_id, created_at DESC)`: list orders by `created_at` (`notifications/actions.ts:14-18`); the existing `(user_id, read_at)` does not serve the sort, and `notifications_user_idx` is redundant. `notifications.application_id` FK has no index.
- `hackathon_team_members.user_id`, `hackathon_registrations.user_id`, `hackathon_teams.leader_id`, `hackathon_announcements.author_id`, `hackathon_events.organizer_id`.
- `analytics_events (created_at)` and `(event, user_id)`; `analytics_events.session_id`.
- `community_posts` pinned prompt (`service.ts:649`) and home "recent" (`service.ts:658-661`): add `(created_at DESC) WHERE parent_id IS NULL AND status = 'visible'` and a partial index `WHERE pinned_at IS NOT NULL`.

### BE-20 Directory and channel summaries scan more than they should
- `server/community/directory.ts:96-98,136-165`: relevance order computes a per-row score and sorts every eligible member on every page, plus `ilike '%x%'` (unindexed) filters. `service.ts:139-140`: each channel recomputes `count(*)` and `max(created_at)` over its posts on every channel list and home load. `connections.ts:201,355`: unread counts run a correlated subquery per accepted connection on every dashboard badge. Fine at launch size; it is the first thing to degrade. Mitigate with a materialised per-channel counter or cached counts and an index on `community_member_state (consent_at, joined_at)` when membership passes a few thousand.

### BE-21 `completeOnboarding` has no prerequisites and is not idempotent
- `server/onboarding/actions.ts:144-154`: the `complete` step sets `onboarding_completed_at = now()` for anyone, every time. Effects: a user can skip every step and satisfy the lab `onboarded` eligibility gate (`server/labs/service.ts:148`); every call overwrites the original timestamp and fires another `onboarding_completed` analytics event, inflating the funnel (`analytics/funnel.ts:11`).
- Fix: require name and role (and stage for the student flow) server-side; `WHERE onboarding_completed_at IS NULL` and track only when a row changed.

### BE-22 Several integrity rules live only in application code
- No DB checks for: hackathon score 1 to 10 (`db/schema/hackathons.ts:336-380` vs app check `actions.ts:821`), hackathon `min_team_size <= max_team_size`, registration/submission window order (`hackathon_events`, only checked in `admin.ts:31-60`, which has no callers: `grep upsertHackathonEvent` shows only its definition, so these rules are unreachable until an admin surface exists), `community_connections.requester_id <> recipient_id`, `community_posts` shape (reply must have `parent_id = root_id`; root has neither), `community_member_state.strike_count >= 0`.
- `submitJudgeScores` writes one upsert per criterion in a loop with no transaction (`actions.ts:859-875`): a failure mid-way leaves a judge's scores partially saved. Wrap in `db.transaction` and add `CHECK (score BETWEEN 1 AND 10)`.
- `admin.ts:111-125`: if wired up later, `upsertHackathonEvent` defaults `status` to `'draft'` and `tracks`/`judgingCriteria`/webhook fields to empty on every update, so a partial edit would demote an open event and wipe settings. Make updates patch-style before use.

### BE-23 Migration hygiene (no defects that block release; recommendations)
- 0017/0018 are additive and pass `migration-safety.test.ts`; `ALTER TYPE ... ADD VALUE` inside the migrator's single transaction is valid on Postgres 16 (compose image `docker-compose.yml:4`) because the new values are not used in the same transaction. Do not use those values in a later migration within the same deploy batch.
- There are no down migrations: rollback is forward-only by design (documented in the safety test). Keep the pre-migration RDS snapshot step in the deploy runbook.
- `db/migrate.ts:5` sets no statement timeout (intentional) but also no `lock_timeout`; a non-concurrent `CREATE INDEX` or `ADD CONSTRAINT` on a busy table (0015 did both on `application_documents`) waits behind long transactions and blocks writers. For future index additions on `notifications`, `analytics_events`, `audit_logs` use `CREATE INDEX CONCURRENTLY` in a separate non-transactional migration and set `lock_timeout = '5s'`.
- `community_reports_open_once_idx` (`0017_community.sql`) keys on nullable `reporter_id`; NULLs are distinct, so reports from anonymised reporters never dedupe (acceptable, they cannot be re-filed).

### BE-24 Background jobs run inside every web process
- `instrumentation.ts:15-28` starts the outbox worker, daily cleanup, storage reconcile and (outside production too) the SQS scan worker in each web container. During blue/green overlap two of each run. Verified safe: outbox (`SKIP LOCKED` + lease), cleanup (idempotent deletes), scan processing (conditional decide, SQS visibility), sweep (`decide` is conditional). Residual: reconcile in `apply` mode from two processes can race on the same orphan delete (harmless, second is a no-op) and the cleanup/reconcile timers restart at every deploy so a frequently redeployed host may never reach the 10 minute first run. There is no outbox backlog metric or alarm beyond log lines (`outbox.ts:97,106`); add a CloudWatch metric/alarm on `count(*) WHERE status = 'pending' AND next_attempt_at < now() - interval '15 minutes'` and on `dead` rows.

---

## Suggested order of work
1. BE-01, BE-07, BE-04 (behaviour that is wrong today).
2. BE-09, BE-08 (privacy and secrets).
3. BE-02, BE-17, BE-18 (request-boundary hardening; small).
4. BE-06, BE-19 first batch (indexes `event_registrations(event_id)`, `analytics_events`, `notifications`, `audit_logs`).
5. BE-03, BE-10, BE-05 (scale and completeness).
6. Everything else as hygiene.
