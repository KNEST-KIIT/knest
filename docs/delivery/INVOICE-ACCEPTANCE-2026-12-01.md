# Invoice acceptance matrix, 1 December 2026

Contract: development invoice `KNEST/2026-27/001` (53 modules, Rs 98,200 net), wording from `docs/commercial/generate.mjs` `DEV_SECTIONS` at commit `88c7e4a` on `origin/claude/knest-invoicing-maintenance-8rh7gd`. Which version KIIT actually holds is still unconfirmed (`CONTRACT-TRACEABILITY.md`).

Branch `claude/handover-final`, local only. Nothing committed, pushed or deployed. This pass supersedes the module statuses in `LOCAL-COMPLETENESS.md` where they differ; that file's rows 40 and 41 were updated.

**States.** Verified locally: built, and proved by an executed test or browser run this session. Ships on: no feature is switched off; `FEATURE_LAB_BOOKING` and `FEATURE_LAB_ATTENDANCE_QR` now default to on and a value of exactly `false` is the only emergency switch (`src/server/features.ts`, `infra/cfn/app.yaml` parameters `FeatureLabBooking` and new `FeatureLabAttendanceQr`, both default `true`). Partial: a named gap. Hosted: needs the owner's AWS, DNS or approval. Not executed: I could not run it.

## Gates, run this session on the final code

| Gate | Result |
|---|---|
| `tsc --noEmit` | clean |
| `eslint src tests` | 0 problems |
| `lint_hardcodes.py`, `check_no_emoji.py`, `validate_tokens.py`, `validate_contrast.py`, `scan-secrets.mjs` | all pass (1186 files scanned for secrets) |
| `check_bundle_budget.mjs` | pass: js 1,298,508 of 1,350,000; css 103,257 of 120,000 |
| Unit tests | 97 files, 1112 tests, all pass. A first run alongside a browser sweep timed out 4 tests (bcrypt, deploy-slot); both files pass alone and the quiet full run is green |
| `next build` | passes, proxy included |
| Integration, 11 sequential batches on the fresh build, real PostgreSQL and Chrome | 484 passed, 1 documented expected failure, 1 skipped; covers axe on every screen, header fit, student, staff and lab journeys |
| Browser sweep, 24 public routes at 390, 768 and 1280 px | no overflow, landmark, label, heading, target-size or console findings after fixes |
| Browser sweep, 12 signed-in personas, 78 page loads at 390 and 1280 px, reduced motion | 8 findings remain, all by design (un-onboarded student sent to onboarding; staff screens a role cannot open return 404) |
| `pnpm audit --prod` | one moderate, documented and ignored |
| `cfn-lint` | **not run**: not installed on this machine |
| `90-load-smoke`, hosted drills, anything against AWS writes | not run |
| `validate_theme_refs.py` | not applicable: needs `examples/golden/` from the design kit, absent here |

Preview mode note: `pnpm dev:local --preview` cannot sign in. Cloudflare's dummy key returns `hostname example.com` and no action, and `verifyTurnstile` requires both, so the human check always rejects. Sign-in sweeps were therefore run in dev mode. Production behaviour is unaffected.

## Changed in this pass

| Area | Change | Evidence |
|---|---|---|
| Module 41 | Per-request CSP nonce for scripts on app-rendered pages; Payload admin and `/api` keep the static policy; 404 page made dynamic so it receives a nonce | `src/server/security/csp.ts`, `src/proxy.ts`; 6 unit tests; integration `29`; browser: `/about`, staff console, 404 |
| Module 40 | Anonymous CMS REST reads limited to 120 per 10 min per address; staff not counted | `route.ts`, `rate-limit.ts`; integration `29` |
| Module 9, 50 | Account profile form rebuilt on shared `Field`, `Input`, `Textarea`: every control now has a name; status and error messages announce; skill remove buttons named; mobile overflow of 93 to 123 px removed | sweep before and after |
| Module 5, 50 | Shared button wraps instead of overflowing narrow cards; fixed heights replaced by minimums | dashboards at 390 px; integration `35`, `36-header-fit` pass |
| Module 20 | Hydration mismatch on onboarding under reduced motion removed | console clean in browser |
| Module 50 | Heading levels fixed on search and hackathons; staff 404 now has header and `main`; non-staff 404 has `main` | sweep |
| Docs | `SECURITY-REVIEW.md` S-01 and S-08 updated; `LOCAL-COMPLETENESS.md` rows 40, 41 | |

## The 53 modules

| # | Module | State | Evidence or gap |
|---|---|---|---|
| 1 | Project foundation | Verified locally | typecheck, lint, tests, build |
| 2 | Data architecture, two schemas | Verified locally | integration `60`, `00` |
| 3 | Migrations and seeds | Verified locally | integration `50`, `60` (migrate from zero) |
| 4 | Design system and token pipeline | Partial | tokens validate and build (`build_tokens.mjs`); invoice wording "pipeline" is ambiguous (HD-22): owner to accept this as the pipeline |
| 5 | Component library and shell | Verified locally | axe `35`, sweep, 20 shared components |
| 6 | Authentication and sessions | Verified locally | `42`, `46`, `49`; QA-004 fixed, owner sets password at activation |
| 7 | Account lifecycle | Verified locally | `28`, `30`, `49`; real email delivery is hosted |
| 8 | Roles and authorisation | Verified locally | `20`, `25`, `32`; assistants already scoped to their own duties (`listLabBookings`), the open note in the design doc is stale |
| 9 | Account screens | Verified locally | `44-account-network-failure`; labels fixed this pass |
| 10 | Payload CMS console | Verified locally | `20`, `43`; Payload's own date and select controls lack accessible names (QA-012, third-party) |
| 11, 12 | Content types, editorial types, media | Verified locally | `20`, `43` |
| 13 | Content delivery layer | Verified locally | `05`, `48-content-cache` |
| 14 | Homepage | Partial | real data only; counters hide at zero; copy needs approval (HD-04) |
| 15, 16 | Programme pages, directories | Verified locally | `31`, sweep |
| 17 | Events and resources | Verified locally | `31`, `33`, sweep |
| 18 | About, Ecosystem, Invest | Partial | render and pass; copy needs approval (HD-04) |
| 19 | Site search | Verified locally | `31`, sweep; heading levels fixed |
| 20 | Onboarding and recommendation | Verified locally | `36-journey-student`; hydration fixed |
| 21 | Application engine | Verified locally | `47`, `70` |
| 22 | Lifecycle and review states | Verified locally | `47`, `70`, `37` |
| 23 | Member dashboard and events | Verified locally | `33`, `36-journey-student`, sweep |
| 24 | Notification centre | Verified locally | `33`, `47` |
| 25-29 | Lab registry, slots, request, head console, assistant roster | Verified locally, ships on | `34`, `34-lock`, `38`, `39` pass; on by default (`false` is an emergency switch); deployed stack still has the old `false` until the release is applied; lab operating policy HD-16 is an owner record |
| 30, 31 | Signed QR pass, two-sided scan | Verified locally, ships on | `44-lab-attendance-qr` passes on a desktop browser; on by default; real-phone test and lab-head review still to be recorded by people; lab-device fixes from the other agent are included |
| 32 | Utilisation reporting | Verified locally | `39` |
| 33 | Application review console | Verified locally | `32`, `37` |
| 34 | Document handling | Verified locally | `27` against a simulated GuardDuty verdict; real malware detection is unproved until the hosted drill runs |
| 35 | Analytics dashboard | Partial | `40` passes; owner must choose which numbers to publish |
| 36-38 | PWA, offline sync, camera scanning | Verified locally, ships on | same as 30, 31; camera and offline behaviour on real devices is unproven |
| 39 | Cloudflare Turnstile | Verified locally | `29`, `30`; production still on the always-pass test key |
| 40 | Rate limiting | Verified locally | `29`; WAF rule on `/api/*` is an infrastructure step |
| 41 | Browser hardening | Verified locally | `29`; style-src still allows inline; Payload admin keeps static policy; HSTS is at CloudFront |
| 42 | Upload safety | Verified locally | `27` |
| 43 | Secrets, encryption, audit | Partial | audit rows `43` pass; rotation not drilled; encryption is infrastructure |
| 44-49 | Hosting, database, storage, mail, edge, monitoring | Hosted | templates and unit tests pass; `cfn-lint` not run; see deployed state below |
| 50 | Accessibility | Partial | automated: axe `35`, sweeps; invoice says WCAG 2.1 AA, build targets 2.2 AA; manual screen-reader walk-through not done |
| 51 | Automated tests | Verified locally | 1112 unit, 484 integration |
| 52 | Performance and search visibility | Partial | bundle budget passes, social card and metadata base exist; no Lighthouse score gate |
| 53 | Documentation, training, handover | Partial | documents exist; role cheat sheets and a training session not done |

## Deployed state (production account 166917387892, ap-south-1), updated 1 December 2026 evening

**Released.** Commit `ce4b8c6` is running on the production host behind the existing preview address (`d1vipkpsr3l07w.cloudfront.net`): app digest `sha256:4c9fae53...3673`, migrate digest `sha256:16808235...754b`. CI was green on every run for that exact commit (the push-triggered integration job failed on 3 `36-journey-student` tests twice and passed on rerun both times; the pull-request run passed each time, so this is an open flakiness risk, not yet explained).

Steps taken, in order: private templates bucket created (`knest-templates-166917387892`, public access blocked, encrypted); change set `release-final-e5d0bb8` executed (46 additions, no replacements of database, instance or existing buckets); change set `labs-on-e5d0bb8` set `FeatureLabBooking=true`; image built by the `release-image` workflow; SSM deploy ran the migration (`0015`), took snapshot `pre-migrate-20261201172518` first, and the host reported healthy.

Verified from outside after deploy: pages return 200 (home, mentors, programs, hackathons, invest, lab-device, login, sitemap); the CSP carries a different nonce on every request; `x-robots-tag: noindex` is still set; `/api/health` is 200. Not verified: signed-in flows and a document upload through GuardDuty on the live host (the hosted malware drill has not been run).

**Still not live to the public.** `SiteUrl` is the CloudFront preview address, `SiteIndexing=off`, and Turnstile is on Cloudflare's always-pass test key. New cost: GuardDuty Malware Protection for S3 (per GB scanned), a KMS key and extra alarms; the Mumbai GuardDuty price is not confirmed.

## Invoice non-module commitments

| Commitment | State |
|---|---|
| Production deployment on AWS, configured and live | Deployed to the preview address, not public; design is EC2 plus CloudFront, not Amplify, a variation the owner must accept (HD-22) |
| AWS and Cloudflare resources in KNEST-owned accounts, credentials handed over | Hosted: not done; the account is operated through the root profile, which `IAM-OPERATOR-AND-SETTINGS.md` says to replace with a scoped role |
| QR pass and scanning working end to end | Built, gated: see 30, 31, 36-38 |
| 30 days of post-launch defect support | Not started: no launch |

## Defects in the invoice itself

Bank and vendor fields are unfilled placeholders; the status line says "delivered, deployed and in production", which is not true; it names AWS Amplify and WCAG 2.1 AA. Recommend reissuing once the above is settled. The invoice file was not edited.

## Owner action list, in order

1. `gh auth login`, push `claude/handover-final`, open the PR, wait for CI.
2. Create the scoped operator role (`IAM-OPERATOR-AND-SETTINGS.md`) and stop using root.
3. Apply the app stack change set with the new screening parameters; release the image; run `malware-drill-remote.sh` and `restore-drill.sh`.
4. Replace Turnstile test keys, set the enquiry inbox, confirm the alert subscription, decide on `FeatureLabBooking`.
5. DNS and certificate cutover per `CUTOVER-RUNBOOK.md`, then `SiteUrl` and `SiteIndexing=on`.
6. Approvals: copy (HD-04), privacy and terms (HD-06), lab policy (HD-16), the Terms page question, SIEL deadline and brochure, which analytics numbers to publish.
7. A person runs the lab QR protocol on real phones and the manual screen-reader script.
8. Confirm the invoice version KIIT holds; reissue.

## Not done in this pass

`cfn-lint`; Lighthouse scores; the module 43 rotation drill; role cheat sheets and training outline (module 53); module 44-49 hosted checks; the lab-device and hackathon fixes (another agent, uncommitted, not reviewed or retested here beyond the integration batches that cover them).
