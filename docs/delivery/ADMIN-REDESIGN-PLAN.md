# Admin console redesign: plan, gaps and build order

Status date: 2026-12-07. Scope: the staff console under `/admin/*` (the `(staff)` route group, 12 screens, about 3,300 lines) and the Payload content manager (`/admin` root, `(payload)` group). The member shell was handled separately (commit 0f0e3e1).

## What exists today (surveyed)

| Area | State |
|---|---|
| Overview | Four number tiles and a list of five audit rows. No trend, no funnel, no system health, no quick actions. |
| Members | Server-side paging (25 per page), filters, CSV export, per-row role, deactivate, erase. Scales to thousands of rows already. Missing: invites, role directory, bulk actions, member detail, student access levels. |
| Roles | Seven staff roles in code (`ADMIN_AREAS`). The only way to assign one is a per-row dropdown on an existing account, or SQL through SSM for the first admin. |
| Settings | The `settings` area exists in `roles.ts` and has no page. |
| Tables | One `Table` primitive: no sorting, no sticky header, no selection, no density, no column control. |
| Navigation | A flat list of 12 links. No grouping, no breadcrumbs, no global search. |
| Status colour | Each screen picks its own tag tones. |
| Content manager | Payload's stock admin, unthemed. |

## Principles

1. One page anatomy on every screen: header (title, one-line purpose, primary action, secondary actions), key figures, toolbar (search, filters, views, export), the data, and an honest empty, loading and error state.
2. All list state lives in the URL (search, filters, sort, page, view), so a view can be shared, bookmarked and survives refresh. Existing filters already work this way.
3. Server-side everything for lists: paging, sorting and search run in SQL with an index behind each. Nothing loads a whole table. Target: 50,000 members must feel the same as 50.
4. Figures are real counts from the records. A figure that cannot be computed is left out, never zeroed or invented (existing rule in `getOverview`).
5. Colour has one meaning per tone, defined once (`admin-tones`): signal = in progress or primary, positive = done or healthy, caution = needs attention soon, critical = failed or overdue or destructive, neutral = inactive, archive = historical. Colour is never the only signal (a label or icon always accompanies it).
6. Every destructive or access-changing action asks for confirmation, captures a reason where it matters, and writes an audit row.
7. Role-scoped: a screen or action a role cannot use is not shown (existing rule).
8. Accessible by default (WCAG 2.2 AA): keyboard-complete, focus visible, 44px targets, no colour-only meaning, charts have a table or text equivalent.

## Gaps found, and what fills each

| Gap | Fix | Phase |
|---|---|---|
| No trends or funnel on the overview | KPI cards with 30-day sparklines and change versus the prior 30 days; applications funnel by status; signups per day | 2 |
| No system health | Health strip: email outbox dead and pending, document-screening queue, SES/uptime link-outs | 2 |
| No "what should I do now" | Per-role work queues with counts and the oldest waiting item | 2 |
| No quick actions | Invite staff, export members, review next application | 2 |
| No way to invite staff | `staff_invites`: super admin enters email and role, the invitee gets a one-time link, signs up or in with that address, and receives the role | 3 |
| No role directory | "Roles and access" tab: each role, what it can open, how many people hold it | 3 |
| Members list is plain | Avatar, role and status pills, MFA state for staff, last active, row drawer with full detail and history, saved quick filters (Staff, Students, Not verified, Deactivated) | 3 |
| No bulk actions | Select rows: export, deactivate, assign stage (confirm and audit each) | 3 |
| No student access levels | Student access model (L1 to L4 and rooms) once the owner supplies the list | 3b |
| No global search | Command palette: find a member, application or enquiry by name or email, jump to any screen | 4 |
| No breadcrumbs, flat nav | Grouped navigation (Operate, People, Content, Insight, System), breadcrumbs on detail screens | 1 |
| Table has no sort, sticky header, density | `DataTable` primitive: sortable columns by URL, sticky header, row selection, density, empty and loading states | 1 |
| Inconsistent status colour | One tone map for every status | 1 |
| No settings page | Settings: feature flags (read-only state with who changed what), site banner, application cycle dates | 5 |
| Content manager unthemed | Brand the Payload admin (colour, type, logo, nav icons) and add a dashboard view with the same KPI cards | 6 |
| Applications has no pipeline view | Board view by status next to the table; reviewer assignment | 5 |
| Audit trail is a flat list | Filter by actor, action, entity and date; export; diff of before and after | 5 |

## Build order

1. Admin UI kit (`src/components/admin`): `PageHeader`, `StatCard`, `Sparkline`, `FunnelBars`, `Panel`, `Tabs`, `Toolbar`, `Pill`, tone map. Grouped nav and breadcrumbs.
2. Overview rebuilt on the kit with new read-only queries (`src/server/admin/insights.ts`).
3. Members and access: directory rebuilt, roles tab, invitations (migration 0022, invite email, accept flow), bulk actions.
3b. Student access levels, after the owner's list.
4. Command palette and global search.
5. Applications pipeline, audit filters, settings.
6. Content manager theme and dashboard.

Each phase ships behind the existing staff guards, adds tests, and is committed on its own.

## Scale notes

- Directory queries use keyset-friendly indexes; the sort columns offered are only those with an index (`created_at`, `last_active_at`, `email`).
- Counts for KPI cards are cached per request, and the 30-day series is one grouped query each, not one query per day.
- Invites are rate limited per inviter and per target address, expire after 7 days, are single use, and store only a hash of the token.
- Bulk actions are capped (100 rows) and run in one transaction with one audit row per person.
