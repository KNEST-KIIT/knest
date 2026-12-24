# Community launch checklist

Scope: the members' Community with co-founder matching (card, directory, intros) and private messages between accepted
pairs. Everything is behind `FEATURE_COMMUNITY`, which is off unless set to exactly `true`. This page is for the operator
who turns it on. Build detail is in `COMMUNITY-SPEC.md`.

## What exists

- Join gate (18+ confirmation, separate opt-in to show a card), channels, threaded posts, reactions, reports, blocks.
- Co-founder card: what I am building, what I want in a co-founder, commitment (full-time, part-time, exploring), focus areas.
  Edited at `/dashboard/community/profile` with a live preview.
- Directory at `/dashboard/community/members`: filters (skill or focus area, school, commitment, looking-for text),
  order by best match (shared skills and focus areas, then newest) or newest, and a "Recommended for you" strip.
- Intros: one note of 10 to 300 characters, at most 5 per day per member. The recipient accepts or declines; the sender can
  withdraw. States: requested, accepted, declined, withdrawn. A declined pair cannot ask again.
- Messages for accepted pairs only: conversation list with unread counts, thread, polling every 8 seconds while the tab is
  visible (no streaming), 60 messages per hour per member. One unread notification per conversation.
- Blocking a member, or reporting one of their messages, closes the thread for both sides (read only, shown as closed).
  A report copies the message and up to five before it. Moderators see it in Admin, Moderation and can warn, mute, suspend
  or dismiss (hide and remove apply to posts only).
- Dashboard Community card and a section menu inside the room show new intros and unread messages.
- Anonymising a member deletes their intros and messages. A report already made keeps its own frozen copy.
- Withdrawing the card consent ("Hide my card") closes every accepted conversation the member is in (read only for both sides,
  reason `consent_withdrawn`) and withdraws their waiting intros. Showing the card again does not reopen them.
- A retention job removes old data: `pnpm community:retention` (dry run) and `pnpm community:retention --apply`. The periods
  are configuration, not code: `COMMUNITY_MESSAGE_RETENTION_MONTHS` (default 12, from a conversation's last message) and
  `COMMUNITY_REPORT_RETENTION_MONTHS` (default 24, from when a moderator handled a report). Open reports are never deleted.
- A privacy notice DRAFT at `/dashboard/community/privacy`, linked from the join step, with a visible banner that it is pending
  counsel approval (`COMMUNITY_PRIVACY_NOTICE_APPROVED` in `src/components/community/privacy-notice.tsx`).

## Operator steps

1. Apply migrations `0018_community_cofounder` and `0019_member_journeys` (the normal migration job runs them). 0018 adds
   three enum types, the card columns on `community_member_state`, `community_connections`, `community_messages`, new
   notification types and a new report target `message`. 0019 adds the connection close reason `consent_withdrawn`, among
   other member-journey changes.
2. Confirm the stack parameter `FeatureCommunity` exists and is `false` (CloudFormation `app.yaml`, default `false`). It is
   written to SSM `/knest-<env>/config/feature-community` and exported as `FEATURE_COMMUNITY` in the instance env file.
3. Complete the owner decisions below and record who signed each.
4. Seed 2 to 3 real posts per channel, set the weekly prompt, and invite 30 to 50 hand-picked builders (spec section 11).
5. Staging first: update the stack with `FeatureCommunity=true` on staging, walk the flow with two accounts (join, write card,
   intro, accept, message, report a message, block), and check the moderation queue shows the report.
6. Production: update the stack with `FeatureCommunity=true`. To switch off in an emergency set it back to `false`: every
   community page and route answers 404 at once and the dashboard card and navigation entry disappear. Data is kept.
7. After opening, a named moderator reads the open queue daily.

## Owner decisions still open

| # | Decision | Why it blocks |
|---|----------|---------------|
| 1 | Named moderator rota (who, hours, backup, response target such as 24 hours for a first report) | Spec launch requirement. Reports about private messages need a person who will read them. |
| 2 | Counsel sign-off on the 18+ policy (self-confirmation at join is the only check) | Under-18 handling under the DPDP Act and Rules. |
| 3 | Counsel sign-off on message retention. The spec proposes deleting message bodies 12 months after last activity, reports and audit rows after 24 months | The job is built (`pnpm community:retention`) and the periods are environment values. It is not scheduled: someone must run it (or schedule it) after the numbers are recorded. Until then messages are kept until the account is anonymised. |
| 4 | Strike policy. Today: warn, hide and remove each add a strike; every third strike pauses the member for 7 days; a reported message counts when a moderator warns | Confirm the numbers and whether a message report should count as a strike. |
| 5 | Privacy notice update (HD-06): private messages exist, staff can read a message only through a report, no tracking or ads from message content | A labelled draft exists in the product. Counsel must approve or replace the wording, then set `COMMUNITY_PRIVACY_NOTICE_APPROVED` to true and update the site privacy page. |
| 6 | Whether withdrawing the card consent should also close existing conversations (spec section 8 says it ends DMs) | Built as the spec says: withdrawing closes conversations and withdraws waiting intros. Confirm this is the intended policy. |
| 7 | Email for intros and messages | Not built. Notifications are in-app only. The spec allows batched email (at most one per 6 hours, not 22:00 to 08:00 IST). |

## Known limits

- Polling, not push: a new message appears within about 8 seconds, and not while the tab is hidden.
- An intro note and a card may not contain more than one link (notes) or any link (cards) to limit spam.
- No group chats, no message editing or deletion by the sender, no per-conversation mute.
- Relevance is shared skills and focus areas only; it does not read the free text.
- Directory relevance order is stable within a session; a cursor from one sort order is not valid for the other.
