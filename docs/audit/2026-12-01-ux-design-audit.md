# UX and design audit, 1 December 2026

Auditor's view of the whole product as a visitor, student, founder, investor, reviewer and administrator would meet it. Intentionally harsh. Nothing here has been fixed yet except the one regression noted below.

## How this was done, and its limits

- 29 public routes and 21 signed-in screens (12 roles) were rendered at 1280 and 390 px, scrolled to trigger reveals, and screenshotted. Structural facts (heading sizes, call-to-action counts, broken images, console errors, placeholder words) were measured on every one.
- **Looked at directly:** home (desktop and phone), about, programs list and detail, events list and detail, mentors list (desktop and phone) and detail, startups, resources, blog article, ecosystem, invest, contact, hackathons, login, signup, student dashboard (desktop and phone), onboarding, apply, lab booking, investor dashboard, admin overview, members, reviewer applications.
- **Measured only, not looked at:** admissions, get-involved, startup detail, privacy, terms, disclaimer, reset, verify, 404, founder, mentor, alumni and partner dashboards, account, applications, dashboard events, lab-staff, admin enquiries, audit, labs, mail, analytics. Treat findings about these as unreviewed.
- Screenshots were downscaled, which makes small text show coloured fringes. That is a capture artifact, not a defect, and is not counted below.
- Much visible content is seeded demo data ("Example Co. (demo)", "This is a demo article", two events, two startups). Where a gap is really "no real content yet" it is marked **Content**, not design.
- The dev server ran while another agent was restyling buttons, the homepage narrative, the header and dashboards, so some captures show that work part-finished.
- Page-load timings were taken in dev mode and are not meaningful. Performance is not scored.

## Scores

| Dimension | Score | Why |
|---|---|---|
| Visual hierarchy | 5/10 | Strong identity (parchment, oxblood, Fraunces) but screens rarely have a lead. Display type is huge, working text is 11 to 12 px. |
| Consistency | 5/10 | Three different heading scales, two button families, four card styles, native selects beside custom controls. |
| Accessibility | 7/10 | Automated checks clean. Real defects remain where text collides with controls and in destructive-action styling. |
| Usability | 5/10 | Hollow detail pages, dead-end empty states, claims the product cannot back up. |
| Responsiveness | 6/10 | No overflow, but stacked padding and narrow cards squeeze text to a word per line on phones. |
| Performance | not scored | Dev-mode timings only. Bundle budget passes. |
| **Overall** | **5.5/10** | A credible brand wrapped around thin screens. |

## Critical and major findings

| # | Sev | Where | Finding | Fix |
|---|---|---|---|---|
| 1 | Critical | Shared option tiles: mentor filter (desktop), onboarding role step | The radio circle sits on top of the label. "Something else" is cut off; "Fundraising" and "Product" are overprinted. Descriptions wrap to 1 to 2 words per line. One component (`option-list.tsx`), three screens. | Rebuild the tile: indicator in its own column, label never overlaps, minimum tile width, two columns not three at narrow widths. |
| 2 | Critical (fixed, uncommitted) | Every button in a constrained container | My earlier button change removed no-wrap, so the home hero "Start your journey" wrapped to three lines and sibling CTAs became different heights. Restored `whitespace-nowrap`; only three long dashboard labels wrap on purpose. | Done; needs a commit and a button audit once the other agent's restyle lands. |
| 3 | Critical | Investor dashboard, home, about | Claims the product cannot back: "Deal room active", "vetted startups", "founder traction metrics", "Verified KNEST Cohort Startups". No deal room, no metrics exist. | Remove or make true. Honesty is the brand. |
| 4 | Major | Program detail, event detail, mentor detail, startup, article | Detail pages are hollow. Program: no duration, dates, cost, curriculum or outcomes, and an orphan "Ready?" heading with nothing under it. Event: no place, agenda or capacity. Mentor: no bio and no way to ask for an introduction. Article: "This is a demo article." Content plus layout: no template shows what is missing. | Define the detail template per type, show only real fields, and make missing fields hide cleanly. |
| 5 | Major | Programs list | Stage chips overflow ("SCALIN/G", "EXPLORIN/G"). Seven near-identical cards all say "Applications open", so nothing differentiates them; five filters take two rows. | Fix the chip, lead with closing-soon or next-cohort date, collapse filters to the ones that change the result. |
| 6 | Major | Dashboard (all roles) | Hierarchy inverted: 72 px greeting over 11 px content. Ends in two giant empty-state blocks ("No events match your stage", "Resources are on the way"). Four action buttons in two rows of unequal width. | One lead module, collapse empty states to a line, one primary action. |
| 7 | Major | Header | Signed-in "Dashboard" item hangs below the bar like a tab. Admin nav wraps to two rows at desktop width. | Single height nav; overflow into a menu. |
| 8 | Major | Admin members | 16 people are 16 heavy rows with three boxed controls. Role change needs a separate "Apply role" click. "Deactivate" is a neutral outline, not a danger action, next to harmless ones. | Compact table, inline role change with confirm, danger styling for deactivate. |
| 9 | Major | Resources | Page is empty but shows filters, and the lab-booking callout dominates. | Hide filters at zero; lead with the callout deliberately or move it. |
| 10 | Major | Hackathons | Empty state sends an anonymous visitor to "View your dashboard". | Sign-in or follow-for-updates action. |
| 11 | Major | Ecosystem | Infrastructure cards show tangled raw tag text ("co_working"); neon-green triangle image clashes with the palette; six, eight and six equal cards in a row. | Humanise enums; recolour or replace image; vary scale. |
| 12 | Major | Events and cards generally | Raw enum `IN_PERSON` shown. Two items in a three-column grid leave a dead third column. | Format enums; grid that centres or fills with few items. |
| 13 | Major | Contact | Bare form: no direct email, response time, address or privacy note beside it. | Add the contact desk details already on About. |
| 14 | Major | Login and signup | Placeholder `you@kiit.ac.in` assumes KIIT everyone; investors and partners are told otherwise by the product. Form column is narrow with 10 px labels. | Neutral placeholder; larger labels. |

## Minor and consistency findings

- **Type scale.** h1 is 30, 36, 40, 48 or 72 px depending on the page. Body copy on list pages is 12 px; the project rule is 16 px.
- **Cards.** Four card treatments (hairline white, cream-on-cream, dark, bordered tiles). Equal-weight card grids on about, ecosystem, programs and invest: nothing leads.
- **Buttons.** Staff Filter is black, public primary is maroon, secondary is outline in one place and blush in another. The other agent's restyle adds a third.
- **Empty states.** Different heights and tones in six places; most have no next action.
- **Lab booking.** Title touches the header with no top space; "See times and book" and "Open lab pass" are plain underlined links, the main actions on the page.
- **Admin overview.** Counters are not links; a 3 plus 2 grid of zeros; "no staff actions recorded yet" under a page whose purpose is "what needs attention".
- **Mobile.** Nested cards stack three levels of padding, so text is 2 to 3 words per line; the runway chips truncate ("Explo", "Prob"); the mentor filter is nine full-width rows before any content.
- **Brand.** Mono micro-labels (11 px, tracked, uppercase) carry meaning in too many places; they are hard to read and read as decoration.
- **Copy.** "Local" and "Investor" shown as the person's name; "Awaiting confirmation" appears three times on About.

## What works

Identity and type pairing; login and signup split layout; the "Your next step" dark lead panel; honest empty-state copy; focus, labels and landmarks now clean; reduced motion respected.

## Recommended order of repair

1. Option tile (#1), then the heading and card scale (type tokens, one card component), because they touch the most screens.
2. Dashboard and header (#6, #7).
3. Detail page templates (#4) and programs list (#5).
4. Honesty pass on claims (#3) and empty states (#9, #10, #12).
5. Admin tables (#8), then the unreviewed screens listed above.
