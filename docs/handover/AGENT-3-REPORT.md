# Agent 3 report: design system, accessibility, account security

Branch `worktree-agent-aff0d38178892530a`, reset to 458a1a6 (the worktree was created at a different commit). Four commits. Nothing pushed or deployed.

## Built

### S-03 staff second factor (TOTP, RFC 6238)
- Migration `0020_staff_mfa` (journal idx 20; 0019 left free for agent 2). Adds `app.staff_mfa`, `app.staff_recovery_codes`, `app.sessions.mfa_verified_at`. Snapshot `0020_snapshot.json` has prevId pointing at the 0018 snapshot, so whoever merges 0019 must re-chain it (re-run `drizzle-kit generate` or edit prevId).
- `src/server/security/secret-box.ts`: AES-256-GCM with a key derived (HKDF) from the existing `AUTH_SECRET`. No new secret.
- `src/server/auth/mfa/{totp,service}.ts`: enrolment, recovery codes (10, hashed, single use), replay refusal by step, signed 5-minute sign-in challenge, super_admin reset (audited, ends target sessions, not on yourself).
- Sign-in: the password step returns `{mfaRequired, challenge}` and no session for staff with a factor; `POST /api/auth/password/login/mfa` completes it. Rate limits per account and per address. Staff sessions are 12 hours.
- Enforcement backstop for sessions that did not come from the password form (Google, e-mail links): `getSessionUser`/`requireUser` demote an unverified staff session to a member, `requireStaff` redirects to `/dashboard/account/security`, and the Payload strategy treats it as anonymous.
- UI: `/dashboard/account/security` (enrol, verify, recovery codes, super_admin reset form); the login form has the code step; account page links to it.
- Non-staff sign-in is untouched.
- Decision for the owner: enrolment is mandatory only when `STAFF_MFA_REQUIRED=true` is set. Enrolled accounts are always challenged. I did this so turning it on cannot lock everyone out and so the existing integration suite (staff with no factor) keeps passing. Set the variable in production after staff have enrolled. I could not add it to infra (off limits); it is not in `env.ts` either.

### Other security
- S-05: Turnstile action `verify-send` on verify/send, per-mailbox limiter (3/h, keyed on a hash of the address, any IP), resend button carries the widget. Not done: reuse of a young token instead of replacing it, because integration test 47 requires a resend to replace the link.
- S-06: Auth.js POST wrapped in an `authjsPost` limiter (60 per 15 min per address).
- S-07: edge guard refuses anonymous `pagination=false`, `depth>2`, and more than 8 `where` terms; `proxy.ts` passes the query names.
- S-09: hackathon Telegram token and Discord webhook URL are stored encrypted (legacy plaintext still reads). The join code already used `randomInt` at HEAD.
- S-10: `src/lib/safe-http-url.ts`, applied in Payload validate for partners/startups/mentors URL fields, the profile schema, and at render in ecosystem and startup pages. Mentor detail render not changed (agent-owned directory); the write-time validate covers it.

### Design system
- New shared: `ui/icon.tsx` (24px family plus arrow-right/left/up-right/down, check, x, download, refresh, lock, copy, alert and info icons; `shell/icons` re-exports it), `ui/alert.tsx`, `ui/scroll-region.tsx` (CSS edge cue, labelled focusable region), `BackLink`, `ExternalLink`, Button `link` variant and `iconAfter`, `Heading` sizes `page` and `subtitle` with tokens, `Card` `variant`/`padding` (24/32/48px, was 48/64), `EmptyState` `inline` size and lower padding.
- Adopted: Table and ReportTable and About table use ScrollRegion (with `scope="col"`); about 60 unicode arrows and glyphs replaced by Icon across non-owned files; Alert in login, hackathon team and submission forms; hackathon "Anonymous Hacker" is "Member", fake "T" icon replaced, copy button has a name and a live region; DS-04 one option tile (`ui/choices.tsx`, `option-list.tsx` now wraps it, fixing the unspoken descriptions and 1.2:1 border); `rounded-xl/2xl/3xl/lg` mapped to radius tokens in all non-owned files; page-title tier applied to dashboard, events, library, judging, hackathons, search, account, labs and PageHeader; heading overrides on programs, events, about and home removed.
- Fixes: AP-01 file drop zone focus ring and 3:1 border; N7 focus returns to the menu button; N8 apply layout builds `next` from the route param; HM-03 pale focus ring on ink bands; DS-13 scroll-padding-bottom for the tab bar; DS-12 positive tag contrast (about 5.4:1); hero and journey images no longer greyscale, hover scale 300ms; login placeholders no longer `kiit.ac.in`; Forgot-password link is 14px underlined.

## Tests and results
- Unit (vitest, one worker): totp (RFC vectors), secret-box, mfa service, safe-http-url, edge-guard additions. Ran `src/components src/lib src/server/auth src/server/security src/server/hackathons`: 52 files, 467 tests pass. Earlier `src/server/auth src/server/security src/db`: 25 files, 245 pass.
- `tsc --noEmit` clean. ESLint clean on all touched directories.
- Integration written but NOT run (forbidden here): `tests/integration/120-staff-mfa.test.ts` (enrolment, challenge, replay, recovery codes, step-up, reset, 12h sessions, non-staff unaffected) and `121-design-system-a11y.test.ts` (axe at 375 and 1280 on changed screens, scroll region, no arrow glyphs, N7, N8, S-05/06/07/10). Updated tests 28 and 47 to send the verify-send token. They need a run on a machine with room; expect small selector fixes.

## Not completed, and why
- Mass replacement of the other ~30 hand-rolled `role="alert"` boxes, and of raw `<button>` in 43 files: only the files above were converted. Staff pages are agent 1's.
- DS-03 Deactivate trigger and member-actions, ST-01/02 (staff members/audit): inside `(staff)`, left alone.
- N10 (applications list overflow): page is agent-owned; I did not edit it. The shared Card padding cut (48px to 24px a side on phones) very likely fixes it, unverified in a browser.
- N5 staff bar: already fixed at HEAD. N8 and N7 not verified in a browser.
- DS-06 for the `(staff)` and applications pages, DS-11 detail-page gutters, DS-14 lint rules (rounded, text-xs, raw button, arrows), DS-16 ExternalLink adoption across 22 sites, DS-18 loading files, DS-08 text-xs sweep, PD-01/PD-02, HM-01, LS-01 ListingCard, HK-02/05: not done.
- `onboarding/choices.tsx` still duplicates `ui/choices.tsx`; its owner should replace it with a re-export.
- No QR code in enrolment (manual key and otpauth link only).
- S-01, S-02, S-04, S-11 (infra) out of scope. S-08 not done.
