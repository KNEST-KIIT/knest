# Security audit, war room 2026-12-04

Scope: code and configuration review of the worktree `platform-handover-prep-6eb303` (branch `claude/handover-final`).
Method: read-only. No server, build, test run, or AWS call was made. Everything below is from reading source, CloudFormation, IAM JSON, workflows and `package.json`/`pnpm-workspace.yaml`. Anything that depends on live state is listed under "Not verifiable from code".

Not re-raised, per instruction: staff admin pages without their own guard (each area has a layout calling `requireAdminArea`; confirmed, see section 2).

## 1. Result

No P0 and no P1 found. The application layer is unusually well defended: every route handler and server action I traced enforces authentication and ownership on the server, state-changing requests pass an origin check, uploads are quarantined and scanned, no user input reaches raw SQL, and no secret is committed. The risk that remains is concentrated in three places: staff account strength (no MFA), AWS role blast radius (the web host's instance role and the operator role are broader than the documents claim), and deployment facts that code cannot prove (WAF, live headers).

| ID | Sev | Title |
|----|-----|-------|
| S-01 | P2 | Instance role reachable from the web container can read the DB master secret, contradicting the runtime-role design |
| S-02 | P2 | Production operator policy allows an arbitrary root shell on the host, bypassing "operator never reads secrets" |
| S-03 | P2 | No MFA or step-up for staff, including super_admin; 30-day sessions |
| S-04 | P2 (conditional) | WAF template is documented as "written, not yet deployed"; confirm it is attached in production |
| S-05 | P3 | `verify/send` has no Turnstile and its "per address" limiter is per IP plus address; verification and reset links can be invalidated by a stranger |
| S-06 | P3 | Auth.js built-in POST routes bypass the `/api/auth/google/start` limiter |
| S-07 | P3 | Anonymous CMS read cap only inspects `limit`; `pagination=false` and query shape not capped |
| S-08 | P3 | Payload admin and `/api` use a static CSP with `script-src 'unsafe-inline'` |
| S-09 | P3 | Hackathon team join code from `Math.random`; Telegram bot token stored in clear |
| S-10 | P3 | URL fields lack a scheme allowlist (staff-authored CMS hrefs, member `websiteUrl`) |
| S-11 | P3 | S1 spike operator policy has `ec2:*`, `rds:*`, `cloudfront:*` on `*` |
| S-12 | P3 | Dependency hygiene: beta auth library, accepted advisories, no automated update PRs |
| S-13 | Info | Data-layer functions behind layout-only guards (`getOverview`, `funnel.ts`) |

## 2. Authorization matrix (route handlers and server actions)

Legend: enforced = the check is in the handler or in the service function it calls as its first step (file:line). "limit" = rate limit. Origin check applies to every POST/PUT/PATCH/DELETE through `src/proxy.ts:11` and `src/server/security/edge-guard.ts:80-95`; it is not repeated per row.

### 2.1 Public or semi-public

| Route | Anonymous | Member | Staff | Enforced? | Limit | Captcha |
|---|---|---|---|---|---|---|
| POST /api/auth/password/login | yes | - | - | n/a, credential check `actions.ts:30-61` | IP 20/15m, account 10/h, failures only (`login/route.ts:11-45`) | login, action+hostname bound (`turnstile.ts:63-65`) |
| POST /api/auth/password/signup | yes | - | - | n/a | IP 5/h (`signup/route.ts:8`) | signup |
| POST /api/auth/password/reset/request | yes | - | - | n/a | IP 5/h | password-reset |
| POST /api/auth/password/reset/confirm | token | - | - | 256-bit single-use token, hashed at rest (`tokens.ts:30-50`) | IP 20/h | none (token) |
| POST /api/auth/password/verify/send | yes | - | - | n/a | IP 5/h, IP+email 5/h (`verify/send/route.ts:10`) | none (see S-05) |
| POST /api/auth/password/verify/confirm | token | - | - | single-use token, row lock (`actions.ts:138-228`) | IP 20/h | none (token) |
| POST /api/auth/google/start | yes | - | - | n/a | IP (login bucket) | none |
| POST /api/auth/google/link | - | own session + current password | - | `currentLinkSession` + password compare (`link/route.ts:9-24`) | IP+user, account | none |
| ALL /api/auth/[...nextauth] | yes | - | - | Auth.js | WAF only (S-06) | none |
| POST /api/enquiries | yes | yes | - | n/a | IP 3/h | contact |
| POST /api/analytics/track | yes | yes | - | allow-listed event, 2 KB cap (`client-events.ts`) | IP 60/10m, fail closed | none |
| GET /api/health | yes | - | - | no data returned | none | none |
| GET /events/[slug]/calendar.ics | yes | - | - | public content | none | none |
| GET/POST... /api (Payload REST) | read published | - | role per collection | `access.ts:26-47`, every collection has create/update/delete = `canWrite(area)` | anon read 120/10m | none |

### 2.2 Member

| Route | Authn | Ownership or role check | Limit |
|---|---|---|---|
| POST /api/applications/start | `requireUserOrThrow` `actions.ts:56` | slug only; one row per (user, program) | 10/h (inside) |
| POST /api/applications/[id]/answer | `actions.ts:118` | `loadOwnedApplication` userId match, 403 otherwise `actions.ts:119-120` | 600/h |
| POST /api/applications/[id]/documents | route `documents/route.ts:21` then `actions.ts:169` | owner, draft only, MIME allow-list, magic-byte sniff, 10 MB | 20/h per user, 1200/h site |
| GET /api/applications/[id]/documents/[q] | `documents/[q]/route.ts:17` | SQL join `applications.userId = user.id` line 22 | 120/h |
| DELETE same | `actions.ts:277` | owner, draft only, row lock | 20/h |
| GET .../status | `actions.ts:300` | owner | 900/h |
| POST /api/applications/[id]/submit | `actions.ts:312` | owner | none beyond captcha (application-submit) |
| POST /api/events/[id]/register, unregister | `events/actions.ts:25,82` | self | 60/h |
| POST /api/notifications/[id]/read | `notifications/actions.ts:35` | `userId = session` in WHERE line 38 | 300/h |
| POST /api/onboarding/step | `onboarding/actions.ts` (all 7 functions start with `requireUserOrThrow`) | self | 120/h |
| GET/PATCH/DELETE /api/profile, /api/profile/photo | `getSessionUser` first in each handler | writes only `session.id` row | 60/h |
| POST /api/labs/[slug]/request | `requireUserOrThrow` `request/route.ts:10` + service `service.ts:133` | eligibility, verified, active | 20/h, captcha lab-booking |
| GET /api/labs/[slug]/availability | `requireUserOrThrow` | none needed | 240/h |
| POST /api/labs/bookings/[id]/respond | `service.ts:310` | `booking.userId === session.id` line 312 | 120/h |
| POST /api/labs/bookings/[id]/cancel | `service.ts:364` | booker or lab head or lab admin lines 365-369 | 120/h |
| POST /api/labs/bookings/[id]/decide | `service.ts:222-223` | `requireManager` (lab head or lab_admin/super_admin) | 120/h |
| POST /api/labs/bookings/[id]/attendance | `service.ts:407-410` | `requireStaffOfLab` and assistant must be assigned | 120/h |
| /api/lab-attendance/* (10 routes) | `qrRoute` flag + `requireUserOrThrow` in every function (`attendance-qr.ts:47,81,92,219,255,302,325,358,395`) | pass: owner only line 221; checks: owner or lab actor line 361; keys: owner, admin, or head sharing a booking line 96-105; review: `canManage` line 576 | 600/h per user |
| /api/community/* (16 routes) | `communityRoute` -> `member()` -> `requireUserOrThrow` `service.ts:58`; flag `FEATURE_COMMUNITY` default off `features.ts` | intros: requester or recipient only `connections.ts:106-107`; messages: accepted pair, not blocked `connections.ts:259-264`; posts: `authorId = viewer` on edit/delete `service.ts:403-434` | per route buckets, see `rate-limit.ts` |
| Hackathon server actions (`'use server'`, `hackathons/actions.ts:1`) | mutations all `requireUserOrThrow`; reads check event visibility `actions.ts:119-123` | team actions re-read membership under row lock; judge scoring requires assignment `actions.ts:814+`; webhook URL host allow-listed | `enforceRateLimit` on register/team/vote |

### 2.3 Staff

| Route | Check (first statement) | Role |
|---|---|---|
| POST /api/admin/applications/[id]/status | `review.ts:131` `requireStaffOrThrow('applications')` | program_manager, reviewer, super_admin |
| GET /api/admin/applications/[id]/documents/[q] | route `requireStaffOrThrow('applications')` line 25; audit row on read; only non-draft applications and clean files | same |
| POST /api/admin/enquiries/[id]/handled | `enquiries/actions.ts:53` | content_admin, super_admin |
| POST /api/admin/mail/[id]/resend | `email/admin.ts:68` `'mail'` | super_admin only |
| POST /api/admin/members/[id]/active | `members/actions.ts:35` `'users'` | super_admin only; self and last-admin guards; sessions deleted |
| POST /api/admin/members/[id]/staff-role | `members/actions.ts:77` | super_admin only; role validated against enum; sessions deleted; audited |
| POST /api/admin/members/[id]/anonymise | route line 21 `requireStaffOrThrow('users')` before any lookup; confirm-by-email | super_admin only |
| POST /api/admin/labs, /api/admin/lab-departments | `labs/manage.ts:48`, `department-admin.ts:22-25` | lab_admin, super_admin |
| POST /api/labs/[slug]/manage | per function `actorFor` + `requireManager` (`manage.ts:91,140,162,188,205,227`); head-only escalations blocked (lines 98, 100, 209, 231) | lab head or admin |
| GET /api/labs/report.csv | `reports.ts:53-58`; CSV formula neutralised `reports.ts:143-146` | admin or head of that lab |
| /api/admin/community/reports (2 routes) | `moderation.ts:42,50,83,117` `'moderation'` | content_admin, super_admin |
| Staff pages | layouts call `requireAdminArea` (`(staff)/admin/*/layout.tsx`) | per area |

Gaps found in the matrix: none exploitable. Informational items are S-13 and the note that `submit/route.ts:9-10` runs the Turnstile check before authentication, so an anonymous caller can spend Turnstile verifications (a call to Cloudflare each) without a rate limit. Trivial; the fix is in S-05.

## 3. Findings

### S-01 (P2) The web container can obtain the database master secret

Expected: the design in `src/db/runtime-role.ts:10-14` says a flaw in the application "can no longer rewrite the schema or read the master secret (which the instance role may no longer read either; see app.yaml)".

Actual:
- `infra/cfn/app.yaml:821-830` (`ReadOnlyItsOwnSecrets`) grants `secretsmanager:GetSecretValue` on `Database.MasterUserSecret.SecretArn`.
- `infra/cfn/app.yaml:928` sets `HttpPutResponseHopLimit: 2`, which lets a process in a Docker bridge container reach IMDSv2 and obtain the instance role credentials (the AWS SDK in the container needs this for S3, SQS and SES).
- The same role also holds `rds:CreateDBSnapshot`, `elasticloadbalancing:Register/DeregisterTargets` on all target groups, and read access to the auth, payload and origin-verify secrets.

Impact: an attacker with code execution in the web container (for example via a future dependency flaw) can read the master credentials, connect as the database owner, change the schema, and edit or delete `app.audit_logs`, which the runtime role is specifically prevented from doing (`runtime-role.ts:55-57`). The comment and the template disagree, and the template is what runs.

Repro (review only, do not run in production): from a shell in the app container, `curl -H "X-aws-ec2-metadata-token: $(curl -X PUT -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' http://169.254.169.254/latest/api/token)" http://169.254.169.254/latest/meta-data/iam/security-credentials/`, then call `get-secret-value` for the master secret ARN with those credentials.

Fix (pick one, in order of effort):
1. Remove the master secret from the instance role. Have the CI deploy role (OIDC, `ci.yaml`) read it and pass it to the host as a SecureString parameter on the `SendCommand` call for the migration step only, or run migrations from CI through an SSM port-forward.
2. Block the container's route to 169.254.169.254 (an iptables rule in `DOCKER-USER`) and give the container its own scoped credentials: a separate role assumed by the deploy script with only the documents bucket, queue, SES and runtime-secret permissions.
3. At minimum correct the comment in `runtime-role.ts:13` so the owner knows the separation is not yet real.

Verification: after the change, `aws sts get-caller-identity` from inside the container returns a role whose policy simulator result for `secretsmanager:GetSecretValue` on the master ARN is `implicitDeny`; and `pnpm migrate` still succeeds in the deploy document.

### S-02 (P2) Operator can run an arbitrary shell as root on the production host

Expected: `infra/iam/operator-policy.json` ends with a deny on reading secret values, and the S1 policy is titled "TheOperatorNeverReadsSecretValues".

Actual: `infra/iam/operator-policy.json:43-57` allows `ssm:SendCommand` on `document/AWS-RunShellScript` against any instance tagged `knest-deploy-target=production`. The condition is `StringEqualsIfExists`, so the document ARN (which has no tag) always passes and the instance ARN needs the tag. A command run this way executes as root with the instance role, so the operator can read `/run/knest/*.env` during a deploy, call `secretsmanager:GetSecretValue` using the instance role (the deny applies to the operator's own identity only), or open a reverse path. Mitigation already present: the operator reaches this policy through `operator-trust-mfa.json` (MFA, four-hour age), which is good.

Repro (review): `aws ssm send-command --document-name AWS-RunShellScript --instance-ids <prod> --parameters commands="aws secretsmanager get-secret-value --secret-id knest-production/auth-secret"` as the assumed operator role.

Fix: remove `AWS-RunShellScript` from that statement and keep only `knest-production-deploy`; provide any needed smoke test as a parameterised step inside the deploy document (the template already centralises deploy there). If a break-glass shell is needed, make it a separate role with session logging to CloudWatch and a ticket requirement.

Verification: `iam simulate-principal-policy` for `ssm:SendCommand` on the `AWS-RunShellScript` document returns `implicitDeny`; the deploy workflow in `deploy-image.yml` still passes.

### S-03 (P2) No second factor for staff

Expected: accounts that can read every applicant's documents and change roles use more than a password.

Actual: no TOTP, WebAuthn or step-up exists (`grep -ri "totp|webauthn|mfa" src` finds only copy in policy tests). A staff session is created exactly like a member's (`session.ts:36-52`), lasts 30 days (`config.ts:29`), and the Payload bridge trusts it (`auth-strategy.ts:30-47`). Turnstile and rate limits slow guessing, but one phished or reused password gives a super_admin session. Positive: password length is 12 with a 72-byte guard, bcrypt cost 12, role changes revoke sessions.

Repro: sign in as any staff account with only email, password and the Turnstile token.

Fix: for any user with a non-null `staffRole`, require a second factor (TOTP or passkey) at session creation; cap staff session lifetime to 8 to 12 hours; require re-authentication (password or factor within 15 minutes) for `staff-role`, `active`, `anonymise` and document-download actions. Short term: shorten the staff session lifetime and restrict `/admin` at CloudFront to the institute's address range if staff work from fixed locations.

Verification: integration test that a staff login without the factor returns no session row; a session older than the cap is refused by `getSessionAndUser`.

### S-04 (P2, conditional) WAF may not be attached in production

Actual: `infra/cfn/waf.yaml:6` says "STATUS: written, not yet deployed or validated by CloudFormation". `edge.yaml:212` takes `WebAclArn` as a parameter. Application-level limits cover the sensitive routes, so this is not a hole, but the origin does depend on the WAF for volumetric and managed-rule protection, and the limit on `/api/auth/*` (100 per 5 minutes per IP) exists only there.

Fix and verification: confirm out of band that the distribution has a `WebACLId` (`aws cloudfront get-distribution-config`), that `RateLimitAuth` is in block mode, and that the SizeRestrictions_BODY override (count) matches the 12 MB `proxyClientMaxBodySize` in `next.config.ts:41`. Not checked here because live AWS was out of scope.

### S-05 (P3) Verification mail endpoint: no human check, weak per-address limit, link invalidation

Actual: `src/app/api/auth/password/verify/send/route.ts:10` limits `verifySend:<ip>` and `verifySend:<ip>:<email>`. The comment says "per address so one mailbox cannot be flooded from many connections", but the key includes the IP, so many IPs can each send 5 per hour to one mailbox. `issueToken` (`tokens.ts:38`) deletes any outstanding token for the identifier before inserting a new one, so a stranger repeatedly requesting a link for a victim's unverified address keeps replacing the link the victim is about to click. The password reset request has the same replace behaviour but is behind Turnstile.

Repro: `POST /api/auth/password/verify/send {"email":"victim@x"}` from several addresses within the victim's 24-hour window.

Fix: add Turnstile action `verify-send` to the route; add a bucket keyed on the email alone (not the IP), for example 3 per hour; make `issueToken` reuse an unexpired token younger than a few minutes instead of replacing it.

Verification: unit test that the sixth request for the same email from different IPs gets 429; test that a second request within the window does not invalidate the first link.

### S-06 (P3) Direct Auth.js POST bypasses the Google start limiter

Actual: `src/app/api/auth/[...nextauth]/route.ts:17` exports `handlers.POST` unchanged. A client can POST `/api/auth/signin/google` directly and skip `limitByIp(request, 'login', 'google')` in `google/start/route.ts:19`. It starts an OAuth redirect only (no credential check), so impact is cost and noise.

Fix: wrap `POST` and apply the same `limitByIp`, or return 404 for `/api/auth/signin/*` and `/api/auth/signout`, which the app does not use. Verification: `curl -X POST /api/auth/signin/google` returns 404 or 429.

### S-07 (P3) Anonymous CMS list cap covers `limit` only

Actual: `edge-guard.ts:104-116` caps `limit` for anonymous `/api/*`. Payload's REST also honours `pagination=false`, deep `depth`, and arbitrary `where` operators. `maxDepth: 3` is set (`payload.config.ts`), but I did not find a `maxLimit` on any collection. Public collections are published content, so this is availability and scraping, not disclosure.

Fix: set `maxLimit: 100` on each public collection (or `defaultLimit`/`maxLimit` globally in the collection map in `payload.config.ts`), and reject `pagination=false` for anonymous callers in `guardRequest`. Verification: `GET /api/articles?pagination=false` anonymously returns 400 or at most 100 rows. I could not confirm Payload 3.90.2 behaviour offline; treat as "verify".

### S-08 (P3) Static CSP with inline scripts on Payload admin and `/api`

Actual: `csp.ts:62-64` keeps `script-src 'self' 'unsafe-inline'` for `/admin` (Payload) and `/api`. The rest of the site uses a nonce (`proxy.ts:19-26`). This is documented as accepted, and the admin is staff-only, but an XSS in staff-authored content rendered in the admin would run with staff authority.

Fix: when Payload supports nonce injection, move the admin to the nonce policy; until then keep rich-text content to the default Lexical converters (already the case, `rich-text.tsx:16`) and add `Content-Security-Policy-Report-Only` with `report-uri` on the nonce variant for `/admin` to see what would break. Verification: report-only violations drop to zero, then enforce.

### S-09 (P3) Hackathon join code is not from a CSPRNG; webhook secret stored in clear

Actual: `hackathons/actions.ts:239` builds the 6-character team join code with `Math.random` (about 30 bits). Joining is rate limited per user (10/h, `actions.ts:327`) so brute force needs many accounts, and joining a team only adds an attacker to a team of that hackathon. `telegramBotToken` is stored as plain text in `app` (`db/schema/hackathons.ts:113`) and Discord webhook URL likewise.

Fix: use `crypto.randomInt(0, CHARS.length)` per character (and 8 characters). Move the Telegram token and Discord URL to Secrets Manager or encrypt the column with an application key. Verification: unit test that two thousand codes have no repeated-position bias and length 8; schema review shows the column holds ciphertext.

### S-10 (P3) URL fields without a scheme allowlist

Actual: CMS fields `partners.websiteUrl`, `startups.websiteUrl`, `mentors.linkedinUrl` are plain text (`payload/collections/*.ts`) and rendered as `<a href>` (`ecosystem/page.tsx:297`, `startups/[slug]/page.tsx:70`, `mentors/[slug]/page.tsx:61`). A staff user could store `javascript:`; this is staff-authored, so it matters only for a compromised staff account. The member `websiteUrl` (`api/profile/route.ts:26-30`) is a zod `url()` check, which accepts any scheme; today it is only drawn onto the builder card canvas (`lib/builder-card/draw.ts:278`), not linked, so there is no live sink.

Fix: one shared `safeHttpUrl()` (the logic already exists in `hackathons/url-sanitize.ts`) applied in Payload `validate` hooks for those fields and in the profile schema (`.refine(u => /^https?:\/\//i.test(u))`); render only after the check. Verification: a test that `javascript:alert(1)` is rejected by the profile route and by the Payload validate function.

### S-11 (P3) S1 operator policy breadth

Actual: `infra/s1/operator-policy.json` grants `ec2:*`, `rds:*` and `cloudfront:*` on `*` (restricted by a region deny). It is a spike-environment policy; it should be deleted with the S1 stack (`s1-teardown`). Fix: confirm S1 is torn down and detach the policy. Verification: `aws iam list-attached-user-policies` for the operator shows no S1 policy.

### S-12 (P3) Dependency hygiene

Actual: `pnpm audit --prod --audit-level=moderate` gates CI (`ci.yml:75-76`) and the lockfile pins patched transitives with overrides (`pnpm-workspace.yaml`), which is good practice. Two ignored advisories are build-time only. Remaining: `next-auth` is `5.0.0-beta.32` (a beta on the authentication path), there is no Dependabot or Renovate config (`.github/` has only workflows), and actions are pinned by SHA (good) but not auto-updated. I could not query advisory databases (no network use), so the versions Next 16.4.5, Payload 3.90.2 and Auth.js beta.32 are unverified against current advisories.

Fix: add `.github/dependabot.yml` (npm, github-actions, docker weekly, grouped); schedule a quarterly check of the Auth.js v5 stable release; run `pnpm audit` on the release branch before each deploy (already gated). Verification: Dependabot PRs appear; CI audit stays green.

### S-13 (Info) Layout-only guard on two data modules

Actual: `server/admin/overview.ts:22 getOverview` and `server/analytics/funnel.ts` have no guard of their own; the pages sit under layouts that call `requireAdminArea`. They are not `'use server'` files, so they are not remotely callable, and the instruction was not to re-raise unguarded admin pages. Defence in depth only: add `requireStaffOrThrow` at the top of `getOverview` and each funnel export so a future reuse from a route handler cannot expose them.

## 4. Controls verified as sound (with evidence)

- Session lifecycle: database sessions, random 256-bit token, httpOnly, SameSite=Lax, Secure when `AUTH_URL` is https (`session.ts:36-52`); logout deletes the row (`session.ts:57-63`); deactivation, role change, password reset and first verification all delete sessions (`members/actions.ts:64,98`, `actions.ts:214,299`); inactive users cannot hold a session (`active-only-adapter.ts`); session callback builds an explicit object and never returns the session token (`config.ts:69-100`).
- Login: constant-time path with a dummy hash, generic error, per-IP and per-account failure buckets, bcrypt behind a one-at-a-time gate (`password-work.ts`).
- Account takeover paths: pre-registration cannot set the password that survives activation (QA-004 branch `actions.ts:178-182`); Google sign-in never merges by email while signed out and needs the current password to link (`config.ts:36-62`, `google/link/route.ts`).
- Tokens: SHA-256 digest at rest, purpose-scoped identifiers, deleted on use inside the same transaction as the password change (`tokens.ts`, `actions.ts:283-292`).
- CSRF: origin allow-list on every unsafe method plus `Sec-Fetch-Site: cross-site` refusal when Origin is absent (`edge-guard.ts:82-95`), SameSite=Lax cookies, Next's own server-action origin check. No state-changing GET found.
- Origin protection: `X-Origin-Verify` secret compared in constant time (`edge-guard.ts:49,72-75`), required in production, health check excepted. Client IP is read only from `CloudFront-Viewer-Address` in production (`client-ip.ts`).
- Turnstile: server-side `siteverify`, fail closed in production, action and hostname must match (`turnstile.ts:57-68`); the development bypass exists only without a secret and `NODE_ENV !== 'production'`.
- Upload path: authenticated before the body is read, 10 MB plus overhead cap, MIME allow-list, magic-byte check with `file-type`, random server-side key with sanitised extension (`storage/index.ts`), write to a quarantine bucket whose policy denies read of any version not tagged clean by GuardDuty (`app.yaml:431-438`), served only from the clean bucket at a recorded version, `Content-Disposition: attachment`, `nosniff` (`document-response.ts`). There are no S3 signed URLs; every download is proxied through an authorised route, which removes that class of scope error.
- Profile photo: decoded and re-encoded by sharp with a pixel limit (`photo.ts:20`), stored in the database, served only to its owner.
- SQL: no `sql.raw`; the only raw statements are parameterised or constant (`rate-limit.ts`, advisory locks, `auth-strategy.ts:51`); LIKE input is escaped (`directory.ts:104-106`).
- XSS: no `dangerouslySetInnerHTML`; community text is parsed to a tree and links pass `safeHref` with `rel="noopener noreferrer nofollow ugc"` (`post-body.tsx:13`); CMS rich text uses Payload's default converters; SVG upload is excluded from Media (`media.ts`).
- SSRF: the only server fetches to non-fixed hosts are the hackathon webhooks, restricted to Discord's hostnames over https with no port, no credentials, `redirect: 'error'` and a 5 second timeout; Telegram uses a fixed host with a regex-validated token (`webhook-safety.ts`, `webhooks.ts`). Turnstile and AWS calls use fixed hosts.
- CORS: no `Access-Control-Allow-*` headers are set anywhere; Payload's CORS default is closed.
- Headers: `nosniff`, `X-Frame-Options: DENY`, referrer policy, permissions policy, COOP in `next.config.ts:58-67`; CSP with per-request nonce in `proxy.ts`; HSTS one year from CloudFront (`edge.yaml:174-185`); `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action` restricted. Private paths are `private, no-store` (`next.config.ts:30-37`), and CloudFront caching is disabled for the default behaviour (`edge.yaml:239`).
- Secrets: no key material, tokens or credentials found by pattern search across tracked files; `.env*` ignored and only `.env.example` tracked with placeholders; production environment is validated at start and fails closed (`env.ts`, `instrumentation.ts`); a secret scan runs in CI (`ci.yml:49-50`, `release-image.yml:102`).
- Database: separate runtime role with no DDL and append-only audit log (`runtime-role.ts`), TLS with verification required in production (`ssl.ts`), `rds.force_ssl`, encrypted storage, not public, deletion protection in production.
- Infra: buckets block public access, enforce TLS, SSE, versioning, retained on deletion; ALB listener TLS 1.3 policy; app security group has no SSH and egress only to 443; IMDSv2 required; CI uses GitHub OIDC pinned to the environment subject with actions pinned by commit SHA and least-privilege roles (`ci.yaml`, workflows).

## 5. Remaining risks and recommendations

1. Staff authentication strength (S-03) is the single largest remaining risk to personal data. Treat it as the first post-handover task.
2. Host-level blast radius (S-01, S-02): the single EC2 host runs the web container, deploys, and holds a broad role. Splitting roles removes the most valuable pivot.
3. Community and lab QR features: the community is off by default (`features.ts`), so its extensive controls are untested by real traffic; run the community authorization tests before turning `FEATURE_COMMUNITY` on, including a block-then-message and report-then-message case.
4. Availability under attack: password hashing is serialised with a queue of 20 (`password-work.ts:30-32`), and rate-limit state lives in the primary Postgres. A flood of valid-Turnstile logins can make sign-in answer 503 for everyone, and anonymous routes each perform a database write. WAF rate rules (S-04) and a Turnstile-first check on `/login` before the gate are the mitigations.
5. Single-instance, no malware scan on profile photos (they are re-encoded, which is adequate) and CMS media (staff-only upload).
6. A deliberate gap to monitor: `Sec-Fetch-Site` missing and `Origin` missing allows a non-browser client, by design; authentication is still required.
7. Account recovery relies on email only. Anyone with the mailbox owns the account; there is no recovery-code or notification on password change.
8. Logging: confirm production log retention does not capture the `console.log` of email links (it only does when no mail transport is configured, which the env check forbids in production).

### Not verifiable from code

Live CloudFront response headers and cache behaviour; whether the WAF is attached; actual IAM policies attached in the account versus the JSON in the repository; which advisories currently apply to Next 16.4.5, Payload 3.90.2 and Auth.js beta.32; the Payload REST behaviour for `pagination=false` and `where` on public collections; whether the community flag is on in production.

### Suggested order of work

| Order | Item | Effort |
|---|---|---|
| 1 | S-02 remove `AWS-RunShellScript` from operator policy | 30 minutes |
| 2 | S-01 take the master secret off the instance role | half a day |
| 3 | S-03 staff factor and shorter staff sessions | 2 to 3 days |
| 4 | S-04 confirm WAF attached | 1 hour |
| 5 | S-05, S-06, S-07 route hardening | half a day total |
| 6 | S-09, S-10 small code fixes with tests | half a day |
| 7 | S-12 Dependabot, S-11 policy cleanup | 1 hour |
