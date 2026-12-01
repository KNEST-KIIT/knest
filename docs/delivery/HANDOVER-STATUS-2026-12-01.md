# KNEST handover status, 1 December 2026

Branch `claude/handover-final` (from `codex/production-v1` at `6b28ad2`, plus the merge below). Local only: nothing pushed, nothing deployed. This session had no AWS credentials and no GitHub login, so every hosted step is listed under "What only you can do".

This file supersedes `docs/CURRENT_STATE.md` (8 October) for the question "where does the product stand". Older documents under `docs/delivery/` remain the evidence for what they describe.

## 1. What changed in this pass

The most advanced line of work (`codex/production-v1`: hackathons, lab QR, directors, reliability audit) did not contain the document malware-screening pipeline, so **document uploads were refused in production** (no scanner was ever configured). That pipeline existed only in the `phase1-release` worktree. It is now merged:

| Area | Result |
|---|---|
| Screening pipeline | Quarantine bucket, GuardDuty verdicts, SQS worker, clean bucket, five-years-then-backup retention (`docs/delivery/MALWARE-PROTECTION-ARCHITECTURE-2026-10-27.md`) |
| Retired | The HTTP scanner (`MALWARE_SCANNER_URL`) code, stub and deploy wiring. Setting the variable now fails startup on purpose |
| Migration | Screening migration renumbered to `0015` (0014 is the hackathon module); snapshot regenerated and identical to the hand-written SQL |
| Erasure | `anonymise` deletes clean objects and quarantine versions through the new storage API |
| Infrastructure | `infra/cfn/app.yaml` keeps production-v1's alarms (host recovery, RDS, SES reputation, session lookup) next to the screening alarms; S3 client keeps the connect and request timeouts |
| Content | `/admissions` no longer prints the retired "16 February 2027" deadline (a unit test already forbade it); SIEL facts and Terms from the stakeholder files are present |
| Tests | IAM tests accept the pinned AMI; policy and facility-terms tests match the shipped text |

## 2. Evidence (this session, 1 December 2026, local)

| Gate | Result |
|---|---|
| `tsc --noEmit` | clean |
| `eslint src tests` | 0 errors |
| `scripts/lint_hardcodes.py src` | no hardcoded values |
| `scripts/scan-secrets.mjs` | no secrets in 1178 files |
| Unit tests | 95 files, 1104 tests, all pass |
| `next build` | passes |
| Integration, 12 sequential batches against the fresh production build, real PostgreSQL, real browser | every file passes (one documented expected failure, KN-22c); includes axe scans of every screen, student, staff and lab journeys, document upload through the screening pipeline, anonymisation, migrations from zero |
| Content cache test (`TEST_CONTENT_CACHE=on`) | pass |
| `cfn-lint` 1.58.0 on every template plus the rendered S-1 and production variants | clean |
| `pnpm audit --prod --audit-level=moderate` | one moderate, documented and ignored |

Not run: `90-load-smoke` (opt-in), hosted drills, anything against AWS.

## 3. Audit against the contract (53 modules)

Source of truth for wording: `CONTRACT-TRACEABILITY.md`; code-level status: `LOCAL-COMPLETENESS.md`. After this pass, every module that can be built and proved without a hosted environment is built and passes its tests. What remains is not engineering:

| Group | State |
|---|---|
| Modules 1-24, 33-35, 39, 42 (foundation, accounts, CMS, public site, applications, review, documents, analytics, Turnstile, upload safety) | Done locally; documents now go through screening |
| Modules 25-32, 36-38 (labs, QR, PWA, offline, scanning) | Built behind `FEATURE_LAB_BOOKING` and `FEATURE_LAB_ATTENDANCE_QR`; real-device and lab-head review still outstanding |
| Modules 40, 41, 43 | Partial: CSP still allows `'unsafe-inline'` (S-01); HSTS is at CloudFront; secret rotation not drilled |
| Modules 44-49 (hosting, database, storage, mail, edge, monitoring) | Infrastructure as code, linted and unit-tested, partly deployed as a password-gated preview; this release has not been applied |
| Modules 50, 53 | Automated accessibility clean; manual screen-reader walk-through and staff training not done |
| Extras not in the 53 | Hackathon arena, directors section, SIEL admissions panel |

## 4. What only you can do

In order. Commands: `docs/delivery/OPERATOR-COMMANDS.md` and `S-1-CREATE-RUNBOOK.md`.

1. `gh auth login`, push `claude/handover-final`, open a PR into `codex/production-v1`, and wait for CI (it runs the same gates as above plus the image scan).
2. AWS login with the scoped operator role (the `claude-deploy` profile has expired credentials). Apply the app stack change set from a private S3 template URL (`app.yaml` is over the 51,200-byte inline limit), passing `LogRetentionDays` explicitly. The new release **requires** `QUARANTINE_BUCKET`, `DOCUMENTS_BUCKET`, `DOCUMENTS_KMS_KEY_ARN` and `MALWARE_SCAN_QUEUE_URL`; the server refuses to start without them (`src/server/env.ts`).
3. Release the image through the release workflow. Migration `0015` marks any pre-existing document row `unscannable` (fail closed); a deployment with no uploads has none.
4. Run the hosted drill `scripts/ops/malware-drill-remote.sh`. Real malware detection is **unproved until this runs**; the integration suite uses a GuardDuty simulator.
5. Run the restore drill `scripts/ops/restore-drill.sh` and record the time.
6. Replace the always-pass Turnstile test keys; verify the SES sender and request production access; confirm the SNS alert subscription; set the enquiry inbox parameter.
7. Public cutover (`CUTOVER-RUNBOOK.md`, `DNS-MIGRATION.md`): ACM validation CNAMEs, Route 53 delegation, `SiteUrl`, `SiteIndexing=on`.

## 5. Owner decisions and facts still missing

- **Terms duplication.** On the base branch `/terms/facilities` ("Mentorship and facility terms", version 17 October) carries a second complete Terms document (15 sections) instead of the earlier mentorship, lab, QR and events rules, which are no longer published anywhere. Decide whether that page should be removed or restored. Test `48-stakeholder-content` was changed to assert what ships.
- SIEL application deadline and brochure file (`src/content/siel.ts`, one line each; both states are tested). `/admissions` and `/about` show "awaiting confirmation" until then.
- Governing law and venue for the Terms; approved archive destination and retention clock; whether replaced draft files count as records; Mumbai GuardDuty price.
- Privacy and Terms approval (HD-06), copy approval (HD-04), lab operating policy (HD-16), the contract record and variation (HD-21, HD-22).
- Erasure default for an applicant's answers and documents (see `docs/audit/2026-11-02-edge-case-audit.md`).
- About 35 seconds of downtime per deploy is the current design; zero downtime needs a second slot (`ZERO-DOWNTIME-DEPLOY.md`).

## 6. Known open items in the code

- Public pages render per request (the layout reads the session); database reads are cached.
- (Corrected 2026-12-01: the staff review queue is already paginated; the 2 November note was stale.)
- Lab-device UI panels and the hackathon judge console UI were not reviewed in the edge-case audit.
- Assistants see every approved booking in their lab, not only their own duties (decision pending).
