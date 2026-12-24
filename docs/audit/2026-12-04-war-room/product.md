# KNEST product war room, 2026-12-04

Product team: Principal PM (PPM), Brutal Critic (BC), Founder-experience PM (FPM), Institutional PM (IPM), Systems PM (SPM).
Branch `claude/handover-final`, read-only pass. Nothing was built, run or edited.

## 0. Method and limits (read first)

- The tools available to this pass could read files but could not list directories or search text. The route inventory is therefore assembled from: `src/app/sitemap.ts`, `src/components/shell/nav-config.ts`, `src/server/shell/member-shell.ts`, `src/server/auth/roles.ts`, the docs, the 2026-12-03 tester crawl (67 public URLs and about 150 admin URLs, all 200 or expected redirect), and the page files I opened. Rows are tagged `read` (I opened the code), `crawl` (tester evidence only) or `inferred`. Anything tagged `inferred` needs a one-line check before anyone acts on it.
- Not re-raised, per instruction: admin pages lacking guards, `--spacing: 0.5rem`, login disabled until hydration, anything in `docs/audit/rejected/`. Also not re-raised: tester defects D1 to D23 in `docs/audit/TESTER-REPORT-2026-12-03.md` (D4 deep-link loss appears fixed in `dashboard/layout.tsx` via `x-pathname`; I did not re-test).
- Severity: P0 launch blocker or data harm. P1 breaks a core persona journey or makes the product state something untrue. P2 real friction or missing function that a pilot will hit. P3 polish or risk to watch.
- Every finding has a stable id `PM-nn`. Confidence is stated where it is not high.

---

## 1. Route inventory

### 1.1 Public (no session)

| Route | Purpose | Reality | Source |
|---|---|---|---|
| `/` | Landing, journey self-locator | Functional. Signed-in users are redirected to `/dashboard`; `/?public=1` bypasses | crawl |
| `/about`, `/admissions`, `/disclaimer`, `/privacy`, `/terms`, `/terms/facilities` | Institutional and policy pages | Render. Privacy and terms text still marked unapproved (HD-06); copy approval HD-04 open | crawl, docs |
| `/programs`, `/programs/[slug]` | Catalogue with stage filter; "is this for me" then Apply | Functional end to end. Closed or opening-soon programs offer only a generic `/contact` link (see PM-12) | read |
| `/events`, `/events/[slug]` | Events and RSVP | Functional (RSVP, capacity, cancel). No attendance outcome (PM-09) | read |
| `/mentors`, `/mentors/[slug]` | Find mentors by need | Directory only. Terminal action is an external LinkedIn link. No request path (PM-04) | read |
| `/startups`, `/startups/[slug]` | Venture directory | Functional, honest empty state. Staff-entered only | read |
| `/invest` | Ecosystem page for investors | Content assembly (demo days, startups, stories) plus one generic contact button. Deliberately not a dealflow (architecture doc) | read |
| `/ecosystem`, `/get-involved`, `/resources`, `/resources/[slug]`, `/blog`, `/blog/[slug]` | Storytelling and content | Render; content depends on CMS entries | crawl |
| `/hackathons`, `/hackathons/[slug]` | Tournaments, teams, submissions | Code exists (registration, teams, submissions, notifications). No tournament seeded in the tester run, so only the empty state is observed (PM-13) | read, crawl |
| `/contact` (`?topic=`) | Enquiry form, honeypot, Turnstile | Functional; lands in `/admin/enquiries`. The only conversion path for mentors, investors, partners, faculty, notify-me | crawl |
| `/search` | Cross-collection search | Functional. Raw query text recorded (KN-29, known, open) | docs |
| `/login`, `/signup`, `/reset`, activation link | Auth | Functional. Signed-in users still see the forms (D18) | crawl |
| `/sitemap.xml`, `/robots.txt` | SEO | Present; site noindex until `SITE_INDEXING=on` | read |

Visitor header lists Programs, Startups, Ecosystem, Events, Resources, About. Mentors, Hackathons and Contact are footer only (D23).

### 1.2 Member (session required)

| Route | Purpose | Reality | Source |
|---|---|---|---|
| `/onboarding` | Six-step role, goals, stage, interests, profile, recommendation | Functional. Mentor branch collects organization, expertise, availability onto `users` | read |
| `/dashboard` | Role-aware home: student, founder, mentor, contribution (investor, alumni, partner) | Functional. Any other role (`other`) falls to the student view (PM-08) | read |
| `/dashboard/applications`, `/dashboard/applications/[id]` | Track applications, view submitted answers, download own files | Functional. No decision message or next steps (PM-02) | read |
| `/apply/[program]` | Start, multi-step form, upload with malware screening, review, submit | Functional end to end per tester | read |
| `/dashboard/library`, `/dashboard/events`, `/dashboard/account` | Library, my events, profile and account | Functional; account overflows at 375px (D3) | crawl |
| `/dashboard/lab-booking`, `/dashboard/lab-staff` | Lab slot requests and lab head console | Functional. Flag semantics conflict with docs (PM-16) | read |
| `/dashboard/community/*` | Channels, directory, intros, messages, join | Built, OFF in production (`FEATURE_COMMUNITY` must equal "true"). Two criticals from the tester fixed but not re-tested in a browser | read, memory |
| Notifications | A section on `/dashboard`, bell links to `/dashboard` | Functional but not a page (D9) | crawl |

### 1.3 Staff (staffRole; non-staff get 404)

| Route | Area (roles) | Reality |
|---|---|---|
| `/admin/overview` | any staff | Counts per role: awaiting review, enquiries, community reports, members, last 5 audit rows. No mentor, event or startup queue |
| `/admin/applications`, `/admin/applications/[id]` | applications (program_manager, reviewer) | Queue with filter, search, oldest-first, Waiting column. Detail shows answers, files, history; status form with internal note. No applicant profile, scoring, assignment, bulk action or export (PM-05, PM-06) |
| `/admin/enquiries` | enquiries (content_admin) | Inbox, Mark handled. No assignee, no reply from the product |
| `/admin/members` | users (super_admin) | Search, deactivate, staff role change. Shows email and role only (PM-15) |
| `/admin/moderation` | moderation (content_admin) | Community report queue (flag-dependent) |
| `/admin/labs`, `/admin/audit`, `/admin/analytics`, `/admin/mail` | lab_admin / super_admin | Labs and utilisation CSV; audit with filters (no actor or date filter, open item); funnel counts only (PM-07); mail outbox |
| `/admin` (Payload) | per collection | CMS for programs (with question builder), events, mentors, startups, cohorts, resources, articles, homepage. Event registrations live in schema `app`, so Payload cannot show them (PM-09) |

### 1.4 API (read or inferred)

`/api/admin/applications/[id]/status` (POST, staff), `/api/admin/applications/[id]/documents/[questionId]` (staff, audited), `/api/applications/[id]/documents/[questionId]` (owner), `/api/community/*` (flag), public Payload REST (rate limited 120 per 10 min per address), `/api/admin/*` (staff, rate limited). Guards are the first statement per `guards.ts`. Full API list not enumerated (tooling limit).

---

## 2. Findings

Format per finding: route, severity, steps, expected, actual, fix, verification.

### PM-01  Student journey strip shows the wrong stage for two of seven stages
- Route: `/dashboard` (student view, `student-view.tsx`)
- Severity: P1
- Steps: sign up, onboard as Student, choose stage "Validating it" (`validation`) or "Established" (`established`), open `/dashboard`.
- Expected: strip reflects the chosen stage.
- Actual: `ROADMAP_STAGES` has five ids (exploring, idea, mvp, early_revenue, scaling). `findIndex` returns -1 for `validation` and `established`, `activeIndex` falls back to 0, and the line reads "Stage 1 of 5: Exploring" with no progress. The enum and `nav-config` STAGE_LABELS carry seven stages and `recommend()` routes `validation` to VALIDATE, so the student is told two contradictory things.
- Fix: map all seven enum values onto the five display steps (`validation` to the Idea step, `established` to the last), or derive the list from the enum. Keep one mapping used by both dashboard and nav-config.
- Verification: unit test iterating `journeyStage.enumValues` asserting a valid index and label for each; manual render for the two stages.

### PM-02  Applicants get a status and nothing else: no decision message, no next steps
- Routes: `/dashboard/applications/[id]`, `/admin/applications/[id]`, `/dashboard` (student accepted card)
- Severity: P1
- Steps: staff moves an application to Accepted or "Not this time"; applicant opens the notification, then the application page.
- Expected (USER_JOURNEYS J3): "Status: ACCEPTED, with next steps from the program manager"; a rejection that says what to do next.
- Actual: the staff note is explicitly internal and "never included in the applicant's notification" (`status-form.tsx`). The application page shows generic text ("The team will contact you if they need anything else"). The accepted card on the dashboard promises "Check your onboarding schedule and lab resources", and no schedule exists in the product. Rejected applicants get no reason, no alternative program, no re-apply guidance. D15 shows the notification body also carries a bare path, not a link.
- Fix: add an optional applicant-facing "Message to applicant" beside the internal note, stored on the status-history row, included in the notification and email, shown on the application page. Add per-program default next-step copy (CMS field) used when no message is typed. Remove or soften the "onboarding schedule" sentence until a schedule exists. Rejected template links to open programs for the applicant's stage.
- Verification: integration test that the message reaches notification, email and detail page while the internal note does not; copy check that the accepted card makes no claim the product cannot back.

### PM-03  Mentor pipeline dead-ends after onboarding
- Routes: `/onboarding` (mentor branch), `/dashboard` (mentor), `/admin/overview`, `/admin/members`
- Severity: P1
- Steps: sign up as Mentor, enter organization, expertise, availability, finish, land on `/dashboard`.
- Expected (J4): "Your mentor profile is with our team"; staff see it, review it, publish it.
- Actual: the data lands on `users`. A public profile exists only when staff create a Mentors CMS document with `userId` set (`getMentorByUserId`). Staff have no queue: `getOverview` has no mentor figure, `/admin/members` shows email and role only, so the answers are invisible without database access. The recommended-path CTA says "Complete profile" and `pathHref('MENTOR')` returns `/dashboard`, where the only action is "Contact Advisory Team". The mentor is asked to complete something that cannot be completed.
- Fix: (a) CTA copy "Your profile is with the team"; (b) "Mentor profiles awaiting review" count on `/admin/overview` for mentor_manager; (c) members filter `role=mentor` showing the onboarding answers; (d) one-click "Create draft profile" server action that creates the Mentors draft prefilled and linked by `userId`. No migration.
- Verification: integration test: onboard as mentor, assert the count increments for mentor_manager and not for reviewer; assert the draft is linked and not public until published.
- Confidence: high on the queue gap (overview and members code read); medium that no other screen shows it (Payload users collection not inspected).

### PM-04  A startup that needs a mentor cannot ask for one
- Routes: `/mentors`, `/mentors/[slug]`
- Severity: P1
- Steps: founder opens `/mentors`, picks a need in NeedSelect, opens a mentor.
- Expected: a next step that leads to a conversation KNEST can see.
- Actual: the only action is "Connect on LinkedIn" (off platform, untracked, no protection for mentor load). The availability badge (open, limited, unavailable) is a signal with no action behind it. The page says mentors are vouched for by KNEST, then hands the founder to a third-party site, so KNEST cannot show how many mentor connections it produced.
- Fix, stage 1 (no backend): "Ask KNEST to introduce you" button that opens `/contact?topic=mentor-intro&mentor=<slug>` with the need prefilled; enquiries inbox routes to mentor_manager. Stage 2 (only if volume justifies, see section 4): `mentor_requests` table, request states, mentor accept or decline, 14-day auto-expiry.
- Verification: enquiry created with mentor slug and need; admin sees it; count of requests per month becomes a reported number.

### PM-05  Reviewer cannot see who the applicant is
- Route: `/admin/applications/[id]`
- Severity: P2
- Steps: open any submitted application as reviewer.
- Expected (J 7b): "answers in the configured order, documents inline, applicant profile".
- Actual: header shows name and email only. School, graduation year, journey stage, skills, bio, LinkedIn, and prior applications are on `users` but not shown. A reviewer judging "is this for me" has to guess the applicant's stage and school.
- Fix: a profile card in the aside (school, year, stage, bio, LinkedIn, number of earlier applications, email verified yes or no). Query only; reviewer already may read the applicant row.
- Verification: integration test that reviewer sees profile fields and a non-staff member cannot; audit log unaffected.

### PM-06  No export or comparison for the committee
- Route: `/admin/applications`
- Severity: P2
- Steps: a program closes with 80 submissions; the committee wants a shortlist meeting.
- Expected: one sheet to compare applicants.
- Actual: one row at a time; no CSV, no side-by-side, no score, no assignment. The decision happens in a spreadsheet outside the product, so the audit trail records the result but not the deliberation.
- Fix: CSV export of the filtered queue (name, email, school, year, stage, status, submitted, waiting days) reusing the formula-neutralising helper already used by lab utilisation export. Scoring is deferred (section 4).
- Verification: export test with a cell beginning `=`, `+`, `-`, `@` is neutralised; export is audit-logged because it carries personal data.

### PM-07  The institution has no view of its own outcomes
- Routes: `/admin/analytics`, `/admin/overview`
- Severity: P1 (for institutional admin), P2 otherwise
- Steps: a dean asks "how many students from which school applied, got in, and ran events this term".
- Expected: a term report by school or department, program and stage, exportable.
- Actual: analytics is `super_admin` only (`ADMIN_AREAS.analytics = []`), shows funnel event counts beside table counts, no date range, no school or program breakdown, no export. There is no staff role for an institutional viewer. The one cross-cutting number, "Activated Builders", includes outsiders because KIIT affiliation is not recorded (PM-10).
- Fix: a `/admin/reports` page with term filter and three tables (applications by program and status; members by school and stage; events by registrations and, once PM-09 lands, attendance), each with CSV. Access: see the disagreement in section 3 (new read-only role versus scheduled CSV to named people). Do not add a dashboard of vanity counters.
- Verification: numbers reconcile with `getTableTruth()` as the existing analytics reconciliation does; role test for whichever access model is chosen.

### PM-08  Faculty are invisible: no role, and they land on the student dashboard
- Routes: `/onboarding`, `/dashboard`, shell identity line
- Severity: P2
- Steps: a faculty member signs up and picks the closest role ("other").
- Expected: a pathway that fits (refer a student team, mentor, host a session, supervise).
- Actual: `platformRole` has no faculty value. `other` is labelled "Member"; `dashboard/page.tsx` sends every role not in founder, mentor, investor, alumni, partner to `StudentDashboard`, so faculty see "Start with events and the fundamentals. No idea required." and a student stage strip.
- Fix, step 1 (copy and routing, no migration): an `other` pathway card with three real actions that already exist (refer via `/contact?topic=referral`, offer to mentor via `/contact?topic=mentor`, host an event via `/contact?topic=partnership`). Step 2 only if faculty volume appears: add `faculty` to the enum (migration) and a referral entity.
- Verification: render test that `other` does not get the student strip; enquiry topic `referral` is accepted by the contact form and visible to content_admin.

### PM-09  Staff cannot see who registered for or attended an event
- Routes: `/events/[slug]`, `/dashboard/events`, staff console
- Severity: P1 (medium confidence)
- Steps: staff runs a workshop with 60 RSVPs and wants the roster and a headcount.
- Expected: roster, check-in, attendance count, CSV.
- Actual: RSVP, capacity and cancel exist for members. Registrations live in schema `app`, which Payload cannot display, and the staff nav (`STAFF_ICONS`: overview, applications, enquiries, moderation, members, labs, audit, analytics, mail) has no events entry. QR attendance exists only for labs and is gated. So "did people come" is unanswerable inside the product, which is the evidence an institution reports upward.
- Fix: `/admin/events/[id]/roster` listing registrants with a manual Attended toggle (one boolean column, migration) and CSV. QR for events stays gated behind the existing lab threat-model work.
- Verification: integration test: register, mark attended, count appears in the report from PM-07; audit row for each toggle.
- Confidence: medium. Verify first that no roster screen exists elsewhere (one grep for event registrations in `src/app/(staff)`).

### PM-10  KIIT affiliation is not recorded
- Routes: `/signup`, `/admin/members`, `/admin/analytics`, Community
- Severity: P1 for institutional reporting and Community safety, P2 otherwise
- Steps: anyone with an email address signs up as Student.
- Expected: the product can tell a KIIT student from an outsider; the owner question "member = KIIT email or admitted?" is open.
- Actual: no affiliation flag found in the files read. Copy says "Meet other KIIT builders", programs are written for KIIT students, and counts treat every account as a KIIT member.
- Fix: non-blocking `affiliation` (kiit_verified, self_declared, external) derived from verified email domain at activation, editable by staff, shown in members and report filters, used for Community eligibility. Never a wall at signup (J1 says no wall before value). Requires the owner answer first.
- Verification: unit test on domain parsing (subdomains, lookalikes); report excludes external by default.
- Confidence: medium (I did not read the signup server code; the owner question in project memory is the stronger evidence).

### PM-11  Founder dashboard and hackathons make claims the product cannot back
- Routes: `/dashboard` (founder, student), `/hackathons`
- Severity: P2
- Steps: read the founder dashboard with no startup, then the hackathons page.
- Expected (architecture doc section 6, content honesty): nothing implies capability that does not exist.
- Actual: founder card says to "Connect your pitch deck, co-founders, and funding status to unlock direct investor introductions and institutional grants". No pitch deck, co-founder or funding fields exist, the button goes to `/contact`, and investor introductions are a manual desk. Student cards say applications are "reviewed by the KNEST faculty and EIR committee" and "evaluated by KNEST mentors and committee members", which no code establishes. Hackathons hero promises "seed capital", "national founder networks", "incubation grants" and a "hackathon badge" for lab reservation; none is in the product. The empty hackathons state sends a signed-in member to "View Your Dashboard", which is where they came from. Spacing earlier "Active Cohort" and "Deal Room" labels were already removed; these are the remaining ones.
- Fix: rewrite to what is true ("Tell the KNEST team about your startup. They add it to the directory after review."), have the owner confirm or remove reviewer-composition and funding claims, change the empty-state action to "Get notified" or "See events".
- Verification: extend the existing content-integrity gate (`src/content-integrity.test.ts`) with a banned-phrase list for these strings; owner sign-off recorded in HD-04.

### PM-12  "Closed" and "opening soon" programs dead-end at a generic contact form
- Routes: `/programs/[slug]`, `/apply/[program]`, `/dashboard/applications`
- Severity: P2
- Steps: idea-stage student follows the recommended "Find a program" to a program that is not open.
- Expected: the apply page comment promises "offers 'notify me' instead of a dead end".
- Actual: `ApplyCta` shows "Ask about this cohort" linking to plain `/contact`. No subscription, no email when the program opens. The student's interest is lost at the exact moment it is highest, and staff cannot count interest.
- Fix: "Notify me when it opens" that creates an enquiry with `topic=notify&program=<slug>` (no migration), and a staff action (or the CMS publish hook) that lists those emails when the status flips to open. A proper subscription table is the later version.
- Verification: submit from a closed program; enquiry carries program slug; dashboard shows "We will email you" state.

### PM-13  Accepted students do not become founders
- Routes: `/dashboard`, `/dashboard/applications/[id]`
- Severity: P2 (medium confidence)
- Steps: student is accepted; opens `/dashboard`.
- Expected (J3): acceptance offers to change `platformRole` to founder, and the dashboard becomes the founder view with startup, program, next milestone.
- Actual: `dashboard/page.tsx` picks the founder view only when `platformRole === 'founder'`. `StudentDashboard` has its own accepted card, which implies the transition is not wired. I did not find an offer-to-switch in the files read.
- Fix: on first view after acceptance, a one-time card "You are in [program]. Switch your dashboard to Founder view?" that writes the role through the existing account action, never silently.
- Verification: integration test: accept, open dashboard, card appears once; confirm switches view; decline persists.

### PM-14  Public header hides Mentors and Contact from the people who need them
- Routes: all public pages (header)
- Severity: P2
- Steps: a startup looking for a mentor lands on the site as a visitor.
- Expected: Mentors reachable from the header.
- Actual: header lists six items; Mentors, Hackathons and Contact are footer only (D23). Mentors are the product answer to a founder's second question.
- Fix: add Mentors (and Contact as a button) to the visitor header; drop one lower-traffic item if width forces it.
- Verification: header snapshot at 375, 768, 1280; analytics shows `/mentors` entry share rises over two weeks.

### PM-15  Staff member list is not usable for operating a cohort
- Route: `/admin/members`
- Severity: P3
- Steps: find all mentors, all students in one school, all unverified accounts.
- Expected: filter by platform role, school, stage, verified.
- Actual: free text search plus Staff only and Deactivated only. Rows show email and role. No school, stage or verified filter, no export.
- Fix: three filters (role, school, verified) and CSV via the same helper as PM-06; makes PM-03 and PM-10 cheap.
- Verification: query tests for each filter; export audit-logged.

### PM-16  Lab booking flag semantics and docs disagree
- Routes: `/dashboard/lab-booking`, `/admin/labs`
- Severity: P2 (verify before acting)
- Steps: read README ("behind FEATURE_LAB_BOOKING, off by default"), LOCAL-COMPLETENESS ("not enabled anywhere real until HD-16"), then `features.ts` ("Every feature ships ON... unless set to exactly false").
- Expected: one truth.
- Actual: code defaults labs ON. If production does not pass `FEATURE_LAB_BOOKING=false`, students can request slots before the lab operating policy (HD-16) is approved, and the docs that say otherwise mislead the handover reader.
- Fix: check the production parameter; if labs should be dormant until HD-16, set it false explicitly in the stack, and reword the README and completeness doc to match `features.ts`.
- Verification: `describe` the running app configuration (read only) and confirm nav shows no Labs entry if intended off.

### PM-17  Self-declared mentors receive mentor chrome before any vetting
- Routes: `/onboarding`, `/dashboard`, Community (when enabled)
- Severity: P3
- Steps: sign up as Mentor with any organization text.
- Expected: the product never labels someone a mentor on a public or member-facing surface until staff link a vetted record.
- Actual: dashboard says "Mentor hub" and "Thanks for being here" immediately. The "Verified Mentor" label was already removed. I did not check whether Community cards render the platform role.
- Fix: gate any role badge on a linked, published Mentors record; keep the private dashboard friendly but honest ("Your profile is with the team").
- Verification: Community card test for a mentor with and without a linked record.

### PM-18  Community is the idea-stage student's best next step, and it is off
- Routes: `/dashboard/community/*`
- Severity: P2 (decision, not defect)
- Steps: idea-stage student wants to find a co-founder.
- Actual: the entire answer lives behind `FEATURE_COMMUNITY`, blocked on a moderator rota, counsel on 18+ and retention, strike policy and consent-withdrawal behaviour (memory, 2026-12-03). The recommendation engine never mentions it.
- Fix: none until the owner decisions land. Meanwhile, do not mention Community in any copy (grep for it in dashboard and onboarding); when enabled, add it to the VALIDATE recommendation reason ("people to build with").
- Verification: owner decision log updated; copy scan clean while flag is off.

---

## 3. Journey maps (eight personas)

Legend: S = step, F = friction, M = missing.

### 3.1 First-time student (curious, no idea)
- S: landing, "I'm curious", sign up (name, email, activation email), set password, onboarding six steps, recommendation "Start with events", `/dashboard`.
- F: signup requires an email round trip before a password (activation email about 15 s in sandbox, real SES untested); onboarding heading duplicated (D23); events cards show raw `IN_PERSON` (D17); journey strip wrong for some stages (PM-01); the single next step is good (one lead card).
- M: a reason to come back (no digest, no "this week at KNEST"); a way to find peers while Community is off; affiliation signal (PM-10).

### 3.2 Idea-stage student
- S: "I have an idea", programs filtered by stage, program page, Apply, signup with `next`, onboarding, apply form, submit, track.
- F: the program may be closed (PM-12); application is long form with a malware-checked upload step that can fail late (document_screening_failed notification exists); no way to get feedback on the idea before applying; no teammate search (Community off).
- M: "validate before you apply" content in the product (Library exists, not tied to the idea step); notify-me; applicant-facing decision message (PM-02).

### 3.3 Founder seeking incubation
- S: apply, wait, notification, application page, accepted card, founder dashboard (if role is founder).
- F: silence between Submitted and Under review is not bounded (no "decision by" date); accepted gives no schedule (PM-02); role switch not wired (PM-13); "Register Your Startup Entity" leads to a contact form (PM-11).
- M: self-serve startup profile (draft for staff to publish), milestones, program calendar, cohort-mates list. All deliberately deferred in the architecture doc; the pilot cohort will ask for the first two within weeks.

### 3.4 Startup seeking mentor or funding
- S: `/mentors` by need, mentor page, LinkedIn; or `/invest`, `/contact`.
- F: Mentors hidden in header (PM-14); no request (PM-04); no funding path beyond a contact form; investors see the same startup list as the public, so a startup gains nothing by being in the product.
- M: "open to introductions" consent switch per startup; intro request that carries the startup profile; outcome tracking (did the intro happen).

### 3.5 Faculty
- S: sign up as "other", student dashboard, nowhere to go.
- F: wrong dashboard and wrong label (PM-08); no way to refer a team; no visibility into their referred students' status.
- M: faculty role; referral flow; view of own referrals' application status with consent; event hosting request.

### 3.6 Mentor or industry guest
- S: sign up as Mentor, onboarding mentor branch, "Complete profile", dashboard empty state, contact the team.
- F: asked to complete something uncompletable (PM-03); no knowledge of whether staff saw their profile; no request inbox because requests do not exist (PM-04); programs they support appear only if staff link them in the CMS.
- M: status ("with the team", "published"); an accept or decline for intro requests; a way to set availability that propagates to the public badge (availability is collected on `users` but the public badge reads the CMS Mentors document, so the two can diverge; verify).

### 3.7 Institutional admin (dean, registrar, KIIT leadership)
- S: asks KNEST staff for numbers; staff open analytics (super_admin only) or query.
- F: no role, no report, no school breakdown, no outcome measures (PM-07); event attendance unknowable (PM-09); outsiders counted as members (PM-10).
- M: term report with CSV; read-only access; "outcomes" definitions agreed with the owner (applications, acceptances, startups registered, events held and attended, labs used).

### 3.8 KNEST staff (program manager, reviewer, content admin, super admin)
- S: login, `/admin/overview` (lead card), applications queue, detail, decide, enquiries, CMS.
- F: no applicant profile (PM-05), no export (PM-06), no mentor queue (PM-03), no event roster (PM-09), no reply from the product on enquiries, audit has no actor or date filter, staff member list thin (PM-15). The overview lead card and Waiting column are good and should be kept.
- M: assignment of reviewers; enquiry owner and SLA; one "today" list across queues including mentors and notify-me interest.

---

## 4. PM cross-examination (real disagreements kept)

Each proposal is attacked by the PM whose persona it affects least comfortably. Unresolved items are marked OPEN for the owner.

**A. Applicant-facing decision message (PM-02)**
- BC: this is the single worst gap; a rejected 19-year-old gets "Not this time" and nothing. It outranks everything.
- SPM: free text from reviewers is a liability (tone, inconsistency, grievance). Make it templated per status with an optional line; never required.
- IPM: wants the message stored with the decision for grievance handling.
- FPM: an accepted founder needs "what happens Monday", not a paragraph.
- Outcome: build the optional field plus per-program next-step copy. Reviewer-free-text risk accepted because the alternative is silence. Rule: never required, always stored, never auto-sent for rejection without a staff click (already true since decisions are manual).

**B. Mentor intro request (PM-04)**
- FPM: founders will not fill a contact form to meet a mentor; build the in-app request.
- SPM: the architecture doc rejects a marketplace; with a handful of mentors, a prefilled enquiry that staff broker is the honest product and costs no migration.
- BC: we do not know the mentor count in production (sandbox showed three); building a request table for three people is theatre.
- PPM: stage it. Prefilled enquiry now. Trigger for the table: more than 15 published mentors or more than 20 intro requests in a month.
- OPEN: whether mentors may ever be contacted directly by founders. Owner policy, not engineering.

**C. Institutional access (PM-07)**
- IPM: a read-only role is needed; leadership will not accept screenshots.
- SPM: roles are deliberately coarse (V1 rule); a seventh staff role for one reader is a permission matrix by stages. Send a monthly CSV to named people.
- IPM: a CSV of personal data in email is worse than a role with an audit trail.
- BC: both are premature until the owner defines what the institution wants measured.
- Outcome: OPEN. Recommended order: owner defines the five numbers; build `/admin/reports` under super_admin; decide on the role only after the first real report is requested.

**D. KIIT affiliation (PM-10)**
- IPM: needed for reporting and for Community safety.
- FPM: any wall before value kills curiosity (J1); a student with a personal Gmail must not be turned away.
- BC: if outsiders can apply to KIIT programs, the product is a public form with a login.
- Outcome: non-blocking flag set at activation, checked at apply time when program eligibility says "KIIT students". Needs the owner answer first.

**E. Event attendance (PM-09)**
- SPM: manual toggle only; QR for events must wait for the threat model that lab QR already waits on.
- BC: staff will not click 60 toggles after a workshop.
- IPM: counting attended versus registered is the credible number; skip it and every report is registrations.
- Outcome: build roster and bulk "mark all present, untick absentees" with CSV import of a sign sheet as the fallback. Revisit QR only after the lab real-device protocol passes.

**F. Faculty role (PM-08)**
- PPM: copy and routing now; enum later.
- IPM: faculty are the referral engine; without a role there are no referral numbers.
- SPM: any enum change is a migration plus roles test sweep; `other` already exists.
- BC: no evidence faculty exist as users yet. Do not build a portal for an imagined user.
- Outcome: step 1 only. Step 2 needs 10 faculty sign-ups or an owner statement that a faculty cohort is planned.

**G. Self-serve startup profile**
- FPM: founders should own their page.
- IPM: KNEST vouches for what is listed; draft-then-publish keeps that.
- SPM: CMS drafts make this cheap, but Payload access for non-staff is a new boundary.
- BC: there are no founders yet. Defer until the first cohort is in. Listed under do-not-build-yet.

**H. Community launch (PM-18)**
- FPM: launch now; co-founder search is the top idea-stage need.
- BC: an 18+ gate, no moderator, no retention policy and no consent-withdrawal behaviour is a liability, not a feature.
- PPM: stays off; owner decisions are the critical path, not engineering.

**Where my own proposals may be wrong**
- PM-09 rests on not having found a roster; one search could refute it.
- PM-13 and PM-10 rest on code I did not read (account action, signup). They are verify-first.
- PM-01 is a code fact but only affects two of seven stages; if the owner expects those stages to be rare it drops to P2.
- The ranking below assumes a pilot cohort of roughly one hundred applicants; at five hundred, PM-06 and PM-07 move up.

---

## 5. Ranked opportunities

Impact 1 to 5. Confidence is my belief that the item delivers its stated value. Effort S under 2 days, M under 2 weeks, L longer. Backend = needs a new table, column, enum or service.

| Rank | Opportunity | Findings | Impact | Confidence | Effort | New backend |
|---|---|---|---|---|---|---|
| 1 | Applicant message and next-step copy, fix claims in accepted state | PM-02 | 5 | 85% | S | Yes, one nullable column on status history |
| 2 | Honesty and stage-strip fixes (strip, founder card, hackathon hero, reviewer-composition claims) | PM-01, PM-11 | 3 | 95% | S | No |
| 3 | Mentor intake queue and truthful mentor CTA | PM-03, PM-17 | 4 | 80% | S to M | No |
| 4 | Prefilled mentor-intro enquiry, Mentors in header | PM-04, PM-14 | 4 | 70% | S | No |
| 5 | Applicant profile card plus CSV export in review | PM-05, PM-06 | 4 | 85% | S | No |
| 6 | Notify-me on closed programs via enquiry topic | PM-12 | 3 | 75% | S | No |
| 7 | Event roster, attended flag, CSV | PM-09 | 4 | 70% | M | Yes, one boolean column |
| 8 | Affiliation flag (non-blocking) | PM-10 | 4 | 60% | M | Yes, one column; needs owner answer |
| 9 | Term report page with CSV | PM-07 | 4 | 55% | M | No for super_admin only; yes if a viewer role is added |
| 10 | Accepted-to-founder dashboard switch | PM-13 | 3 | 70% | S | No |
| 11 | Faculty pathway copy and referral topic | PM-08 | 3 | 60% | S | No (step 1); yes (enum, step 2) |
| 12 | Members filters (role, school, verified) | PM-15 | 2 | 80% | S | No |
| 13 | Lab flag reconciliation | PM-16 | 3 | 85% | S | No |
| 14 | Startup intro request with founder consent | (section 3.4) | 3 | 50% | M | Yes, consent flag and request entity |
| 15 | Community launch | PM-18 | 5 | 50% | already built | Blocked by owner decisions, not code |

Why this order: items 1 to 6 remove silence and untrue statements, cost almost nothing and need no migration except one column. Items 7 to 9 give the institution evidence and depend on owner answers. Item 15 has the highest ceiling and is gated by people, not code.

### Do not build (explicit)

| Item | Reason | Revisit when |
|---|---|---|
| Investor dealflow or deal room | No dealflow exists; an empty pipeline tells investors the ecosystem is young (architecture doc section 7) | 10 startups with consent to be introduced, and 3 investor enquiries per month |
| Mentor marketplace, calendars, booking, ratings | Below a mentor count where browsing fails; adds moderation and no-show handling | 15 or more published mentors and 20 or more intro requests per month |
| AI or ML recommendations | Rule-based recommender is explainable and instant; no data to train on | Never for onboarding; revisit for library ranking after 6 months of events |
| Page builder or free layout editing | Would break the design system (permanent) | Never |
| Granular permission matrix | V1 rule; coarse roles plus audit are enough | A named staff team of more than 10 with conflicting duties |
| Rubric engine, weighted scoring, blind review | A pilot of one hundred applications fits a spreadsheet from the CSV export | More than 300 applications per cycle or a formal committee charter |
| Founder workspace (tasks, milestones, documents, team) | Wait for what the first cohort actually asks for | After first cohort retrospective |
| Student or faculty self-serve startup publishing | No founders yet; KNEST vouching is the value | First cohort onboarded and 5 startups requesting it |
| Public counters, leaderboards, streaks, badges | Content honesty rule; zero is truth | Real data above a floor the owner sets |
| Separate faculty or institutional portal | One account and one shell is the architecture; add a pathway, not a product | Never as a separate app |
| Event QR attendance | Needs threat-model review that lab QR already waits on | After lab real-device protocol passes |
| Infrastructure booking beyond labs | No operating policy (HD-16) | Policy approved |
| Notification email digests for all members | Needs a base of active members and a retention decision; adds mail cost and consent surface | 200 monthly actives |

---

## 6. What the pilot should measure (five numbers)

1. Applications submitted per open program, and median days from Submitted to first status change.
2. Share of decided applicants who received an applicant-facing message (target 100 percent after PM-02).
3. Intro requests per month (mentor, investor) and the share answered within 7 days.
4. Event registered versus attended (after PM-09).
5. Share of accounts with a known KIIT affiliation (after PM-10).

## 7. Open owner questions this pass depends on

- Member means KIIT email, admitted student, or anyone?
- Which five numbers does the institution want in a term report, and who may see them?
- Are reviewers allowed to write applicant-facing text, and is a rejection reason ever given?
- Is lab booking meant to be on in production before HD-16?
- Is a faculty cohort planned in the first semester?
- Reviewer-composition and funding statements in dashboard and hackathon copy: confirm or remove.
