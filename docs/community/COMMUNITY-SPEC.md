# KNEST Community: v1 build spec

Principle: a small room that is visibly occupied beats a large empty one. No ads, no metrics games, no monetisation. Few features, done well.

## 1. Research that drives the decisions
- Cold start: start dense and narrow, hand-pick early members, and run few channels, because twenty empty ones make a small group look smaller (Unusual VC, Founderpath, Andrew Chen via Wbcom). Hold short one-to-one chats with early members. IRL events seed the online life.
- Peers: Indie Hackers and Lobsters work because posts are threaded and durable (value compounds). Discord and Slack win on presence and speed but lose knowledge. Product Hunt, Bookface and Peerlist give a reason to return (launches, asks, "who is building what"). Farcaster and Reddit show that small-set norms and light reactions keep tone good. (Platform-specific mechanics are from general knowledge; web search returned only generic cold-start material.)
- Recommendation: durable threaded posts in a few channels, plus DMs and small group chats for people. No global live chat room.
- Anti-patterns to avoid: empty channels; one "general" firehose; engagement-bait notifications; public vanity counts; unanswered first posts; staff-only voice; notification spam that trains people to mute.
- DPDP Act 2023 and Rules 2025 (notified 13 Nov 2025, most duties apply after about 18 months, so mid-2027): data minimisation, purpose limitation, erasure on request, breach notification, and verifiable parental consent for under-18s, with limits on tracking and targeting children. KIIT members are mostly 18+, but some may be 17. Policy: community is 18+ (confirmed at join); anyone under 18 or unknown stays out. No behavioural tracking, no ads. Chat is personal data: store minimally, honour deletion. The search did not cover chat retention periods; counsel must confirm against the gazette text (see HD-06 privacy inputs).

Sources: [Unusual VC](https://www.unusual.vc/build-an-engaged-online-community/), [Founderpath](https://founderpath.com/blog/how-to-build-community), [Circle first 100](https://circle.so/blog/first-100-members), [LiveLaw on DPDP Rules](https://www.livelaw.in/amp/top-stories/digital-personal-data-protection-rules-2025-notified-309928), [Bar and Bench on children's data](https://www.barandbench.com/law-firms/view-point/childs-personal-data-and-privacy-analysing-the-draft-dpdp-rules-2025).

## 2. Codebase fit (what exists)
- Postgres via Drizzle in `appSchema`; text uuid PKs; `users` has `profileVisibility` (public/community/private), `isActive`, skills, interests, goals, `platformRole`; `user_photos` added in migration 0016.
- `notifications` (type enum, href, readAt) with `notify()` writing in-app plus email; `audit_logs` (actor, action, entity, before/after).
- Rate limits: Postgres token bucket `checkRateLimit(key, {capacity, refillIntervalSeconds})`, presets in `RATE_LIMITS`, helpers in `src/server/security/route-limits.ts`. Add presets; do not build a new mechanism.
- `src/proxy.ts`: edge guard plus nonce CSP. Add a test that same-origin EventSource passes `connect-src`.
- Dashboard layout: `requireUser` then `SiteHeader signedIn unreadCount`; nav lives in `site-header.tsx`.
- Errors: `unexpectedError()` returns JSON and 503 for DB trouble. Use it on every route.
- No SSE or WebSocket exists. Infra is one EC2 t4g.small plus RDS db.t4g.micro Single-AZ, CloudFront in front, SES for mail, about 45 to 51 USD per month. Community must add zero services.

## 3. v1 feature set (cut ruthlessly)
Ship:
1. Six seeded channels (staff-editable): Introductions, Show and Tell, Ask the Community, Cofounders and Teammates, Opportunities and Events, Meta. One staff "prompt of the week" pinned in Introductions.
2. Threaded posts: markdown-lite (bold, italic, links, code; no HTML, no images), replies one level deep, edit within 15 minutes, soft delete.
3. Reactions: four kinds (Helpful, Inspiring, Same, Congrats) as lucide icons plus text, no emoji. Totals shown quietly; no leaderboard.
4. DMs and small group chats (max 12). A first message to a non-connection arrives as a request the recipient accepts; "open to messages" is a setting.
5. Member directory with profile cards (photo, name, school/year, role, one-line "building", skills, "open to" tags); respects `profileVisibility`; filters by skill, school, looking-for.
6. Report, block, mute channel; admin report queue.
7. Presence: "N builders here today", coarse "active today / this week", a "New here" badge for 14 days. Typing indicator in DMs only.
Cut: images and files (malware scan cost), voice, polls, public sharing, body full-text search, bots, karma, follower counts, @everyone.

## 4. Data model (Drizzle, schema `app`, migration 0017)
- `community_channels`: id, slug unique, name, description, position int, isArchived bool, createdAt.
- `community_posts`: id, channelId fk, authorId fk users (set null on anonymise), title text null, body text (max 4000), parentId fk self null, rootId fk self null, status ('visible'|'hidden'|'removed'), editedAt, deletedAt, createdAt. Indexes: (channelId, createdAt desc) for roots; (rootId, createdAt).
- `community_reactions`: postId, userId, kind enum, createdAt; PK (postId, userId, kind).
- `community_conversations`: id, kind ('dm'|'group'), title null, createdBy, dmKey text unique null (sorted "idA:idB" for dedupe), lastMessageAt, createdAt.
- `community_participants`: conversationId, userId, role ('member'|'admin'), state ('invited'|'active'|'left'), lastReadMessageId null, mutedAt null, joinedAt; PK (conversationId, userId); index (userId, state).
- `community_messages`: id bigserial (monotonic cursor), conversationId, senderId, body (max 2000), status, createdAt. Index (conversationId, id desc).
- `community_blocks`: blockerId, blockedId, createdAt; PK pair. Block works both ways (no DMs, invites, or visible posts).
- `community_reports`: id, reporterId, targetType ('post'|'message'|'user'), targetId, reason enum (spam, harassment, unsafe, impersonation, other), note, snapshot jsonb (frozen content so a report survives deletion), status ('open'|'actioned'|'dismissed'), handledBy, handledAt, createdAt.
- `community_member_state`: userId pk, joinedAt, confirmed18 bool, openToMessages bool, restrictedUntil null, strikeCount int, lastSeenAt.
- New notification types: `community_reply`, `community_mention`, `community_dm`, `community_invite`.
- Anonymise (extend `members/anonymise.ts`): authored posts become "Former member" (body deleted if never replied to); the member's DMs are deleted; counterpart sees "message removed".

## 5. API routes (JSON, session required, `unexpectedError`, rate-limited)
- GET/POST `/api/community/channels/[slug]/posts` (cursor `before`); GET/PATCH/DELETE `/api/community/posts/[id]`; PUT/DELETE `/api/community/posts/[id]/reactions`.
- GET/POST `/api/community/conversations`; GET/POST `/conversations/[id]/messages` (`after=` cursor); POST `/conversations/[id]/read|invite|leave|accept`.
- GET `/api/community/members`; POST `/api/community/join` (18+ gate); PATCH `/api/community/me`.
- POST `/api/community/reports`; PUT/DELETE `/api/community/blocks/[userId]`.
- GET `/api/community/stream` (SSE).
- Admin: `/api/admin/community/reports`, `/reports/[id]` (action), `/members/[id]/restrict`.
- Rate presets: post 6/hour (3/hour for a member's first 7 days), reply 30/hour, message 60/10 min, dmStart 10/day, reaction 120/hour, report 10/day, directory 120/10 min, plus a site-wide cap to bound cost.

## 6. Realtime on minimum-cost AWS
Recommend SSE over Postgres LISTEN/NOTIFY, with polling as the guaranteed fallback. No new service.
- Each Node process holds one dedicated `pg` connection running `LISTEN community`. Writers call `pg_notify` in the same transaction as the insert, with ids only (never message text; payload under 8 KB).
- `/api/community/stream` returns `text/event-stream`; the hub fans events to open streams in memory, filtered by the user's conversations and channels. Clients refetch by id, so authorisation stays in the normal routes. Events carry `id:`; reconnect uses `Last-Event-ID` plus a catch-up query (`messages where id > lastId`), so a missed event costs one fetch.
- Heartbeat comment every 20 s for CloudFront and origin idle timeouts. Cap about 500 streams per instance and one per tab; beyond that the client polls every 15 s. The UI works on polling alone.
- The LISTEN connection must go straight to RDS, not through a pooler; it costs one connection. It works across two instances because NOTIFY is database-wide.
- To verify in staging: the stream route is uncached and unbuffered through CloudFront (the default `CachingDisabled` behaviour helps), any load balancer idle timeout exceeds 20 s, compression is off for this route.
- Presence: write `lastSeenAt` at most once per 5 minutes per user; the "here today" count is a query cached 60 s.

## 7. Moderation and safety
- Report on every post, message and profile; reporter gets an acknowledgement and an outcome notification.
- Admin queue (`requireStaff`): open reports by age; one-click hide, remove, warn, mute 24 h or 7 d, suspend. Every action writes `audit_logs`. Three actioned reports trigger an automatic 7-day restriction pending review.
- Automated: new-member link limit (1 link per post for 7 days), duplicate-body hash check, slur word list (flag, do not auto-delete), the rate limits above, Turnstile on join.
- Defaults: DMs to non-connections are requests; email and contact data never shown on cards; block is instant and silent; staff cannot read DMs except through a report snapshot (say so in the privacy text). A named moderator rota is a launch requirement.
- Minors: 18+ gate; others see a read-only "Opens when you confirm you are 18+" state.

## 8. Privacy and consent
- Separate, unbundled opt-in at join ("let other KNEST members see your card and message you"), withdrawable in Account. Withdrawal hides the card and ends DMs.
- Retention (confirm with counsel): posts kept while the account is active; DM bodies deleted 12 months after last activity; reports and audit rows 24 months. Export and delete from Account (reuse anonymise).
- Update privacy notice (HD-06), grievance contact, breach runbook. No third-party trackers, no ranking or ads from message content.

## 9. UI screens (existing `components/ui`, tokens, no emoji)
1. `/dashboard/community` home: one column. Lead item is this week's prompt card (largest). Above it "N builders here today" with an avatar row; below it channel chips, a "Needs an answer" strip, recent posts, and a closing "Start a conversation" card.
2. Channel page: one-line collapsed composer on top; list with unread dot, reply count, "New here" badge.
3. Thread: post, replies, reaction row, report menu, sticky reply box that never covers focus (WCAG 2.4.11).
4. Messages: two-pane on desktop, stacked on mobile; requests tab; group-create dialog.
5. Directory: card grid, filters, "Say hello" action; profile card with block and report.
6. Join: three steps (conduct in five lines, 18+ confirm and consent, card line plus channels), ending on a first-intro template: "I am building ..., I need ..., ask me about ...".
7. Admin reports queue.
8. Empty states: staff seed 2 to 3 real posts per channel before launch; zero-states explain the value and offer the first action.
Accessibility: polite live region for new messages, Enter sends and Shift+Enter breaks a line, reduced motion respected, 44 px primary targets, verified at 280 px width with `verify_responsive.mjs --scale=1.25`.

## 10. Notification rules
- In-app by default. Email only for DMs and replies, batched to at most one per 6 hours and never 22:00 to 08:00 IST. Channel activity is an opt-in weekly digest.
- Notify only for: reply to you, mention, DM or invite, report outcome. Never for reactions or new channel posts. Collapse bursts ("3 new messages from Asha"). Per-conversation mute and a "pause for 7 days" switch.
- Feedback may not outrun the truth: show a message as sent only after the server confirms.

## 11. Cold-start plan (operational)
Soft launch with 30 to 50 hand-picked builders. Staff seed intros and a weekly prompt. A named host answers every first post within 24 h. Weekly "what did you ship" thread; one featured member card per week; each KNEST event opens a post-event thread. Open to everyone only after about 10 organic posts per week.

## 12. Phased build order and tests
- P0 (about 3 days): migration, member state, join and 18+ gate, channel seed, directory read, nav entry, `COMMUNITY_ENABLED` flag. Tests: integration for visibility by `profileVisibility`, the gate, flag-off returns 404.
- P1 (about 1 week): posts, replies, reactions, edit and delete, rate limits, block and mute, reports and admin queue, audit rows, notifications. Tests: authorisation (cannot edit others), rate-limit buckets, block works both ways, report snapshot survives delete, anonymise path, markdown sanitisation (XSS) unit tests, axe on feed and thread.
- P2 (about 1 week): DMs and groups, requests, polling endpoints first, then the SSE hub. Tests: two-user delivery and unread counts, block stops send, SSE reconnect with `Last-Event-ID`, polling fallback, 300 concurrent streams on a t4g.small within memory, CSP `connect-src`, idle timeout through CloudFront in staging.
- P3 (about 3 days): presence counts, digest email, directory filters, prompt of the week, privacy text, retention job, export and delete. Tests: retention removes only expired rows, quiet-hours and batching, consent withdrawal hides the card.
- Gate before opening: security review of every id route (IDOR), rate-limit abuse test, counsel sign-off on the 18+ policy and retention, moderator rota named. Run heavy gates one at a time (host is memory-starved).
