# Stakeholder spec against the current architecture

Status date: 2026-12-08. The stakeholder feature list (eight areas) was checked against the code as it stands on `claude/handover-final`. Each row says what exists, what is missing, and how it is built into the existing architecture rather than beside it.

## Fit check

| # | Spec item | Already in the code | Gap | Plan |
|---|---|---|---|---|
| 1 | Five incubation rooms (Ideation, Ignition, Liftoff, Propulsion, Momentum), perks per room, create more, no code changes | Admin-defined **access types** with rooms, assigned per student (migration 0023). The model is right; the language and the perks are missing | No perks or benefits. The five rooms do not exist. UI calls them "access types" | Treat an access type as an **incubation room**. Add `perks` (a list of benefits) and a `description`. Seed the five rooms. Rename the screens to "Incubation rooms". Physical places become "Spaces" inside a room. Perks shown to the student on their dashboard |
| 2a | Departments, labs from the admin panel | `/admin/labs`, departments CRUD, lab create and edit | None | Keep |
| 2b | Assign lab assistants and controllers by email, with invitation emails | `addLabStaff` needs an existing verified account and sends nothing | No invitation for a person without an account. No email when someone is added | `lab_staff_invites` (hashed one-time token, 7 days, one live per lab and address). Existing verified account: added at once and mailed. Otherwise: mailed an invitation, accepted at `/invite/lab/[token]` |
| 2c | Controllers set timetables and block slots; availability shown | Lab console for heads: hours, blackouts, availability, bookings | None | Keep |
| 2d | Admin monitors activity, tracks task completion, issues warnings and reminders | Lab oversight report and utilisation | No tasks, no warnings, no reminders | `lab_tasks` (title, due date, assignee, done) with an overdue state. Admin sends a reminder or warning to a lab's staff: in-app notice plus email, recorded and shown on the lab |
| 3a | Events from the admin panel, registrations, counts, participant details | CMS events plus `/admin/events` roster, attendance, CSV. Hackathons have registrations, teams, submissions, judges, scores, leaderboard in the database | No staff screens for hackathons | `/admin/hackathons`: list, registrations with participant details, teams, submissions |
| 3b | Rank submissions, assign marks | `hackathon_scores`, judge assignment, `getHackathonLeaderboard`, member-side judge scorecard | No staff view of ranking or marks | Leaderboard and per-submission marks breakdown in the hackathon screen; staff can assign judges |
| 3c | Optional AI evaluation; API key set in the admin panel | Nothing | All of it | `ai_settings` (provider, model, enabled, key stored **encrypted**, never shown again). "Evaluate" on a submission produces an advisory score and comments, labelled as AI, never replacing human marks. Settings screen for the key. Off by default |
| 4a | Students list ideas, projects, startups, each with a public URL | Startups exist only in the CMS, staff-managed | Student-created ventures | `ventures` (owner, slug, name, tagline, story, stage, links, status). Public page at `/v/[slug]`. Student editor in the dashboard. Staff can unpublish |
| 4b | Mini-website templates: Contact us, Releasing soon, basic information | None | Templates | Three templates on the venture page: Information, Releasing soon (with notify-me), Contact. One renderer, so a template is a variant, not a new page |
| 4c | Public student profiles and developer portfolios | `profileVisibility`, Builder Card, skills and links stored | No public profile page | `/u/[handle]`: public profile with skills, links and the person's published ventures, respecting visibility |
| 4d | No domains or hosting needed | n/a | n/a | Satisfied by 4a to 4c: everything is a path on kiitnest.com |
| 5a | Notices created and published in the admin panel | Nothing | Notices | `notices` (title, body, audience, status, sent time, recipient count). Audience: all students, a room, selected students, or one event's registrants |
| 5b | Send to individuals or in bulk, by email | Per-user notification plus email exists. `sendEmail` makes an immediate attempt, which is too slow for bulk | Bulk path | A queue-only path into the existing email outbox (retries, expiry, dead-letter already handled). In-app notification rows written in one batch. Cap and audit per notice |
| 5c | Automatic event notifications; lab and platform emails | Application status mails; event registration | Email to registrants of an event. Lab reminders | "Email participants" on the event roster, through the notice machinery. Lab reminders from 2d |
| 6 | One admin dashboard for all of it | Console from this session | Entries for the new areas | New nav entries: Incubation rooms, Hackathons, Notices; settings entry for AI |
| 7 | CMS: copy, events, startup listings | Payload CMS: homepage global, events, startups, articles | None | Keep. Theme aligned to the console |
| 8 | Hosting, repository, backup and recovery, scale planning | AWS stacks, release pipeline, snapshots, restore drill script, runbook | Drills not yet run; some stacks not applied | Tracked in `docs/handover/GO-LIVE-CHECKLIST.md` |

## Build order, one coherent slice at a time

1. **Incubation rooms with perks** (small, builds on migration 0023).
2. **Notices and bulk email**, including "email this event's participants".
3. **Lab invitations, tasks, warnings and reminders**.
4. **Hackathon console and AI evaluation**.
5. **Ventures, templates and public profiles**.

Each slice: migration (expand only), service with audit, staff and member screens, tests, a phone-width check, and a commit. The release pipeline ships after each slice that passes CI.

## Design rules carried through

- Everything staff does is role-scoped, confirmed where it is hard to undo, and audited.
- Anything that emails people goes through the outbox, is rate limited, and is capped per action.
- Anything public (ventures, profiles) is opt-in, reviewable by staff and removable at once.
- Secrets (the AI key) are encrypted at rest with the same key hierarchy as the staff second factor, and are never returned by any API.
- Every new screen uses the console kit (`PageHeader`, `Panel`, `Tabs`, tones) so the product reads as one.
