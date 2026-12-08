# Design war room, 4 December 2026

Team view: Principal Designer, UX researcher, UI critic, interaction and motion, accessibility and mobile. Read-only on source. Nothing was built, run or tested. Everything below comes from reading the code at branch `claude/handover-final` (HEAD 51e4f74). Where a number is computed (contrast, pixel size) the working is shown so it can be rechecked.

## Scope and honesty

- **Read in full or near full:** `src/styles/tokens.css`, `globals.css`; `src/components/ui/*` (button, card, empty-state, heading, section, tag, status-badge, table, skeleton, field, option-list, carousel, library-card); `src/components/shell/app-chrome.tsx`, `icons.tsx`; `components/layout/page-header.tsx`; pages: home, dashboard (page, student-view, next-step-card), applications, events, library, hackathons list, hackathon team-actions and submission-form (forms), programs list and detail, events list, about (table section), admin overview, admin members and member-actions, login, auth layout, apply file field, onboarding choices, contact.
- **Covered by repo-wide grep only (not read screen by screen):** every other `page.tsx` (blog, resources, startups, mentors, invest, ecosystem, get-involved, admissions, search, privacy, terms, disclaimer, lab-booking, lab-staff, account, community room, judging, verify, reset, lab-device, admin analytics, audit, enquiries, labs, mail, moderation). Findings on them come from pattern counts and are labelled so.
- **Brand note.** The brief says black, green, cream. The tokens in the repo are ink navy-black (`#0d1321`), parchment (`#f8f4e9`), oxblood (`--color-signal #7a1f2b`) and brass (`--color-archive`); green exists only as the positive status colour. I preserved what is built. If green is meant to be the accent, that is a brand decision for the owner, not a bug, and it would be a one-file change in `tokens.css`.
- **Not re-raised:** the 0.5rem spacing unit (deliberate), items in `docs/audit/rejected/`, tester-round-2 items N1 to N16, and prior-audit items that are visibly fixed (option-tile overlap, button no-wrap, honesty claims, program detail hollowness, staff overview lead card). Prior-audit items that are **still open** are marked "residual" and only listed once.

## Scores

| Dimension | Weight | Score | Why |
|---|---|---|---|
| Visual hierarchy | 20% | 5/10 | Identity is strong. The signed-in dashboard greeting out-sizes its own lead card. Utility pages carry 72 px headings. Hackathons and about run three to four equal tiles with no lead. |
| Consistency | 20% | 4/10 | Three radius languages, three h1 scales, five-plus hand-rolled button treatments, two option-tile implementations, 35 hand-written alerts. |
| Accessibility | 20% | 6/10 | Shell, Field, Button, Carousel, onboarding choices are careful. The hackathon forms, the apply file field and the old option tile are not. |
| Usability | 20% | 6/10 | Staff overview and dashboard "next step" are good. Empty states and some CTAs are weak. |
| Responsiveness | 10% | 6/10 | Card padding is 48 px per side on a 390 px phone. Tables fine except one. |
| Performance | 10% | 7/10 | Not measured. Reveal wrappers hide content until scroll; grain layer is desktop only. |
| **Overall** | | **5.4/10** | Credible brand, uneven build. Most defects are drift away from components that already exist. |

---

## 1. System-level findings

These touch many screens. Fixing them first closes most of the per-screen items.

### DS-01 P1. Three surface languages: square, small-radius and "app card"
- **Where:** `src/components/ui/card.tsx:15,39` (`rounded-none`, `bg-white`, `p-6 md:p-8`); `empty-state.tsx:31` (`radius-lg`, dashed); dashboards and hackathons use `rounded-xl/2xl/3xl` (counts across `src/app` and `components`: `rounded-2xl` 33, `rounded-xl` 31, `rounded-lg` 21, `rounded-3xl` 1, `rounded-[1.5rem]` auth cover, `rounded-[1.1rem]` builder card). Examples: `student-view.tsx:144,222`, `founder-view.tsx:34,91,142,213`, `mentor-view.tsx:23,52,108,152`, `contribution-view.tsx:49,74,120`, `account/profile-editor.tsx:99,122`, `hackathons/page.tsx:39,49,59,84,109`, `hackathons/[slug]/page.tsx:86` (`rounded-3xl`).
- **Expected:** `tokens.css` states "Radius: three, no more". Cards come from one component.
- **Actual:** `rounded-xl/2xl/3xl` are Tailwind defaults, not KNEST tokens, so roughly 90 call sites sit outside the system. `--radius-xl` is referenced at `the-ecosystem.tsx:8` and is not defined anywhere, so that class resolves to nothing. A member moving from `/dashboard/applications` (square Card) to `/dashboard` (rounded-2xl panels) to `/dashboard/library` (square LibraryCard with a stronger border) meets three card treatments in one session.
- **Fix:** Give `Card` a `variant` (`flat` for editorial public pages, `panel` for signed-in sections) and a `padding` prop (`sm | md | lg`) that replaces the `!p-5`, `!p-4` overrides (`student-view.tsx:202,211,258`). Replace every `rounded-(xl|2xl|3xl)` panel with `<Card variant="panel">`. Remove `rounded-[var(--radius-xl)]` or define it.
- **Verify:** `rg "rounded-(xl|2xl|3xl)\b|rounded-\[[0-9]" src` returns zero. Add the same pattern to `scripts/lint_hardcodes.py`.

### DS-02 P1. Buttons: the `Button` component is bypassed in 43 files
- **Where:** 43 files contain a raw `<button`. Staff primary actions are black ink with no focus-ring or busy state: `admin/members/page.tsx:60-65`, `admin/audit/page.tsx:73`, `admin/applications/page.tsx:178`, `admin/labs/create-lab.tsx:50`, `admin/labs/report/page.tsx:37`, `lab-staff/[slug]/report/page.tsx:46`. `members/member-actions.tsx:70-114` repeats `h-11 min-h-[44px] ... rounded-[var(--radius-sm)]` four times by hand. Many `text-xs underline` text buttons repeat the pattern (`application-form.tsx:569`).
- **Expected:** One role, one variant, same radius (`Button` uses `radius-md`, hand copies use `radius-sm`).
- **Actual:** Four visible primaries: signal fill (Button), ink fill (staff), white-on-ink (`next-step-card.tsx:50`), and underline text. Radii differ by one step (0.375rem vs 0.25rem), which reads as sloppy rather than intentional. Hand-rolled buttons have no `aria-busy` spinner and lose the loading treatment the system rule requires. This is the "Staff Filter is black" item from the 1 Dec audit, still open.
- **Fix:** Add `variant="dark"` (ink fill, for use on parchment only if the owner wants a calm staff look) or, better, drop it and use `primary`. Add `Button size="icon"` and a `LinkButton` text variant (`variant="link"`). Replace the six staff submit buttons and the four `member-actions` buttons. Danger confirm in `member-actions.tsx:103` should be `<Button variant="danger">`.
- **Verify:** `rg "<button" src/app | rg -v "Button"` shrinks to the legitimate icon, tab and menu triggers; visual diff of `/admin/members` and `/admin/audit` shows signal primary.

### DS-03 P1. Destructive trigger is neutral (residual, 1 Dec #8)
- **Where:** `admin/members/member-actions.tsx:78-85` "Deactivate" is the same outline as "Apply role". Only the confirm step turns red (`:103`).
- **Expected:** A destructive trigger uses the danger role everywhere (`tokens-and-color` rule 6). Role change should apply on select-change with the existing confirm, removing the separate "Apply role" button.
- **Fix:** `variant="danger"` outline on the trigger when `isActive`; drop "Apply role"; open the existing role confirm directly from `onChange`.
- **Verify:** keyboard: change the select, confirm opens, Escape cancels and returns focus to the select.

### DS-04 P1. Two option-tile implementations; the older one has the defects
- **Where:** `components/ui/option-list.tsx` (still used by `application-form.tsx:8` and `mentors/need-select.tsx:5`) versus `app/(member)/onboarding/choices.tsx` (ChoiceRows, CheckRows, Chips).
- **Actual in option-list.tsx:**
  - `:39` `aria-label={label}` on a `role=radio` replaces the accessible name and never exposes the description, so a screen-reader user hears "Fundraising" with no explanation. `choices.tsx` does this correctly with `aria-describedby`.
  - Idle indicator uses `--color-line` (`:93`, ~1.2:1). WCAG 1.4.11 needs 3:1 for an essential control boundary; `choices.tsx` uses `--color-line-strong`.
  - Hard-coded `rgba(255,255,255,0.75)` and `rgba(122,31,43,0.08)` (`:47,53`) duplicate token values; `transition-all duration-200` and framer `animate` both run on the same properties.
  - Radio arrow keys select on focus but there is no Home/End, no number keys; `MultiSelect` has no `role="group"` and no group label.
- **Fix:** Delete `option-list.tsx`; export `ChoiceRows`/`CheckRows` from `ui/` (move out of `onboarding/`) and switch the two call sites. Give both a `label` prop for the group name.
- **Verify:** axe on `/apply/*` and `/mentors`; VoiceOver reads label plus description; unselected indicator measures 3:1 against paper-raised.

### DS-05 P1. Alerts hand-rolled 35 times
- **Where:** 35 `role="alert"` in 30 files, with three radii (`sm`, `lg`, `xl`), two text sizes, one with an icon and one without. Hackathon forms have **no role at all**: `hackathons/[slug]/team-actions.tsx:201-210` and `submission-form.tsx:204-213` (error and success boxes) are never announced. See also HK-04.
- **Fix:** One `Alert` (`tone: error | success | info | warning`, optional `title`, icon from the shared set, `role=alert` for error and `role=status` otherwise). Replace all 35.
- **Verify:** `rg 'role="alert"' src | wc -l` falls to the Alert component plus form-level uses; axe live-region check on a failed hackathon submit.

### DS-06 P2. Three h1 scales, and the display rule is only met half the time
- **Where:** From the h1 inventory: `size="display"` (clamp 36 to 72 px) on dashboard, applications, events, library, judging, hackathons, program, event, startup, invest, mentors list; `size="title"` (26 to 40 px) on account, lab-booking, lab-staff, community, all of `/admin/*`, auth, verify, onboarding, apply; `PageHeader` overrides display with its own `clamp(2rem,1.4rem+3.2vw,3.5rem)` (`page-header.tsx:48`).
- **Expected:** One display tier at least 2.5x body for page titles (`components.md` composition rule 2), utility pages quieter.
- **Actual:** `title` tops out at 2.5rem over 1.125rem body = 2.2x, so it fails the stated rule on every admin and account page. `display` at 4.5rem on a utility list ("Your applications", "Your events", `applications/page.tsx:16`, `events/page.tsx:22`) makes a three-row list shout. A member going from `/dashboard/applications` to `/dashboard/account` sees a 72 px heading become a 40 px heading in the same shell.
- **Fix:** Define two tokens: `--text-page` (clamp 2.5rem to 3.5rem, used by PageHeader and all h1 in the shell and staff console) and keep `--text-display` for marketing heroes only. Add `Heading size="page"`. Remove the per-call class overrides listed in DS-07.
- **Verify:** `rg 'as="h1"' src | rg -o 'size="[a-z]+"' | sort | uniq -c` shows at most `hero`, `display`, `page`; computed h1 font-size at 1280 is 56 px on every signed-in page.

### DS-07 P2. Heading overrides defeat the scale
- **Where:** `programs/page.tsx:61` and `events/page.tsx:70` (`size="heading"` plus `text-2xl font-bold`); `(public)/page.tsx:98` (`size="display"` plus `text-3xl lg:text-4xl font-bold`); `about/page.tsx:~268` (display plus `text-3xl md:text-4xl`); `next-step-card.tsx:30` (display plus `text-3xl md:text-5xl`); `page.tsx:160` closing; raw `<h2 className="... text-base font-bold">` in `hackathons/page.tsx:41,51,61` and `hackathons/[slug]/page.tsx`.
- **Actual:** The class passed last wins, so "display" and "heading" mean different sizes in different places and weight jumps 500 to 700 against the "bold for page titles only" rule.
- **Fix:** Add `Heading size="subtitle"` (1.5rem to 2rem) for card titles and section leads; forbid size overrides via className (lint).
- **Verify:** `rg "Heading[^>]*className=\"[^\"]*text-(\[|[0-9a-z]*xl)" src` returns nothing.

### DS-08 P2. Working text is 12 px in many places
- **Where:** `text-xs` (12 px) is body-level copy, not a label, in `hackathons/[slug]/page.tsx` (28 uses), `team-actions.tsx` (19), `submission-form.tsx` (17), `about/page.tsx` (17), `founder-view.tsx` (16), `hackathons/page.tsx` (13), `admissions/page.tsx` (13), `mentor-view.tsx` (13). `--text-micro` (12 px) and Tailwind `text-xs` both exist, so there are two ways to write the same size. Examples: `student-view.tsx:150,169,228,273,277`; `hackathons/page.tsx:44,77,129,160`.
- **Expected:** 16 px body, 14 px as the smallest running text, 12 px only for tags and captions (`typography-and-spacing` rule). Prior audit already flagged this on list pages.
- **Fix:** Ban `text-xs` outside Tag, kbd and captions; map descriptions to `--text-small`. Add a lint rule.
- **Verify:** `rg "text-xs" src --count` drops by roughly 80 percent; at 390 px the hackathon card description is at least 14 px.

### DS-09 P2. Unicode arrows and glyphs instead of an icon set (about 75 sites)
- **Where:** `←` back links (`account/page.tsx:81`, `applications/[id]/page.tsx:22`, `lab-booking/[slug]/page.tsx:27`, `library/page.tsx:51`, `hackathons/[slug]/page.tsx:79`, `gallery/page.tsx:41`, `blog/[slug]/page.tsx:24`, `reset-form.tsx:63,132`, `application-form.tsx:444,605`, `admin/applications/[id]/page.tsx:25`, `admin/labs/report/page.tsx:23`, `lab-staff/*`); `→` and `↗` in about 40 CTAs (`hackathons/page.tsx:94,164`, `programs/page.tsx:75`, `events/page.tsx:84`, `about/page.tsx:195,257`, `contribution-view.tsx:65,97,149`, `founder-view.tsx:115,200`, `mentor-view.tsx:99`, `reset-form.tsx:124`, `verify-confirm.tsx:186`, `admissions/page.tsx:39,112,118`, `invest/page.tsx:116`, `ecosystem/page.tsx:302`, `the-ecosystem.tsx:30`, `the-journey.tsx:96,104,193,219`, `journey-selector.tsx:176,213`, `triple-helix.tsx:266,305,361`, `library-card.tsx:21`, `carousel.tsx:73,76`); `↓ ↺` (`admissions/page.tsx:39`, `the-journey.tsx:219`); `✓ ×` (`account-methods.tsx:172`, `judge-scorecard.tsx:172`, `profile-editor.tsx:265`); `•` as a bullet (`about/page.tsx:121,125`, `ecosystem/page.tsx:149`, `the-journey.tsx:161`); a bare "T" in a coloured square as a team icon (`team-actions.tsx:238`).
- **Expected:** One icon family, `currentColor`, `aria-hidden`. No emoji found anywhere in `src` (checked), so the emoji ban holds. The glyphs above are not emoji but they render in whatever font the OS substitutes, sit on a different baseline from the text, and some are read aloud as "rightwards arrow" because they are not `aria-hidden`: `reset-form.tsx:124`, `verify-confirm.tsx:186`, `hackathons/page.tsx:94,164`, `programs/page.tsx:75`, `events/page.tsx:84`, `contribution-view.tsx:65,97,149`, `founder-view.tsx:115,200`, `mentor-view.tsx:99`, `admissions/page.tsx:39,112,118`.
- **Fix:** `shell/icons.tsx` already holds a 24 px, 1.75 stroke family. Add `arrow-right`, `arrow-left`, `arrow-up-right`, `check`, `x`, `download`; promote it to `ui/icon.tsx`; add `ButtonLink iconAfter="arrow-right"` and a `BackLink` component so the 15 back-links are one thing. The repo has no lucide dependency (`package.json`), so extend the in-house set rather than add a package.
- **Verify:** `rg "[←→↗↓↺✓×•]" src --glob "*.tsx"` returns only the intentional separators; screen reader reads "View program details" with no arrow.

### DS-10 P2. Card padding is huge on a phone
- **Where:** `card.tsx:15,39` `p-6 md:p-8`; `empty-state.tsx:35` `px-6 py-20 md:py-28`; `next-step-card.tsx:26` `p-8 md:p-12`. With the 0.5rem unit these are 48/64 px, 160/224 px, 64/96 px.
- **Actual:** At 390 px: Section gutter 24 px per side leaves 342 px; a Card then takes 48 px per side, leaving 246 px for text. The NextStepCard takes 64 px per side, leaving 214 px. The prior audit's "word per line on phones" finding is not closed.
- **Fix:** Card `p-3 sm:p-4 md:p-6` (24/32/48 px); NextStepCard `p-4 md:p-8`; EmptyState default `py-10 md:py-14` (see DB-02). Do not change the unit.
- **Verify:** `scripts/verify_responsive.mjs <dir> --scale=1.25` at 360 and 390; body text in cards is at least 18 characters per line.

### DS-11 P2. Detail pages bypass `Section` and use a different gutter
- **Where:** `px-6 py-16 md:px-10` hand-copied in `programs/[slug]/page.tsx:39`, `events/[slug]/page.tsx:61`, `startups/[slug]/page.tsx:41`, `mentors/[slug]/page.tsx:33`, `resources/[slug]/page.tsx:39`, `blog/[slug]/page.tsx:22`, and in six `loading.tsx` files.
- **Actual:** List pages use `Section` (`px-3 sm:px-5 md:px-10`, 24 px mobile gutter); detail pages use 48 px mobile gutter. Content jumps 24 px sideways on every list-to-detail navigation at 390 px, and the skeleton matches the detail page, not the list.
- **Fix:** `<Section width="narrow|wide">` wrapper for detail pages; delete the six copies.
- **Verify:** Measure left edge of h1 on `/programs` and `/programs/<slug>` at 390: equal.

### DS-12 P2. Status Tag contrast and opacity-dimmed text
- **Where:** `tag.tsx:9` positive tone: text `#15803d` on `color-mix(positive 12%, white)`. Computed: bg ~ (227,240,232), relative luminance ~0.84; text luminance 0.160; ratio (0.84+0.05)/(0.160+0.05) = 4.2:1 at 12 px bold. Below 4.5:1. (Caution and critical tones compute above 5:1; archive 4.6:1.) Also `student-view`/`events/page.tsx:69` `opacity-70` on a whole Card of past events: muted text `#43415a` blended to 70 percent over white computes about 4.1:1.
- **Fix:** Positive tag: text `--color-positive` darkened to about `#146c35` (4.5:1) or bg mix 6 percent. Past events: drop `opacity-70`, use a "Past" heading and `text-ink-muted`.
- **Verify:** run `scripts/validate_contrast.py` with the Tag pairs added; axe `color-contrast` on `/dashboard/events`.

### DS-13 P2. Fixed bottom tab bar can cover focused controls (WCAG 2.4.11)
- **Where:** `app-chrome.tsx:341-343` fixed bar 3.5rem plus safe-area; `globals.css` sets `scroll-padding-top: 6rem` only; main has `pb-[calc(4rem+env(...))]` (`:329`).
- **Actual:** Tabbing to the last controls of a long form on a phone can park the focused element under the bar when the browser scrolls it to the bottom edge.
- **Fix:** `@media (max-width:1023.98px){ html{ scroll-padding-bottom: calc(4.5rem + env(safe-area-inset-bottom)); } }`.
- **Verify:** at 390 tab through the last 5 controls of `/dashboard/account`: each is fully visible above the bar.

### DS-14 P3. Token drift
- **Where:** `bg-white` 186 uses (token is `--color-paper-raised`, same value, but then dark mode and rebrand would miss them); raw `shadow-xs/sm/md/lg/xl/2xl` about 65 uses against two shadow tokens; `bg-black` 10 (`page-header.tsx:70`, `hover:bg-black/5` in `button.tsx` ghost); `text-white` 62; hex in `triple-helix.tsx:230,231,250,316,317,345,372,373` (`#f4e4e2` is `--color-signal-wash`); `rgba(122,31,43,...)` repeated; `option-list.tsx:47,53`; `password-input.tsx:31` hand-copies the Input class string instead of using `Input` with a slot.
- **Fix:** Add `--color-surface` alias and shadow utilities mapped in `@theme`; replace; extend `lint_hardcodes.py` to cover Tailwind default colours and shadows.
- **Verify:** lint passes; changing `--color-paper-raised` in tokens changes every card.

### DS-15 P3. Motion rules
- **Where:** `reveal.tsx:20-22` 0.8 s and a 30 px rise (rule: 100 to 300 ms, never above 500); `(public)/page.tsx:109-131` `duration-500` hover choreography and an arrow that appears only on hover and only at `md` (no `group-focus-visible`); `animate-pulse` dots that run forever (`hackathons/page.tsx:114`, `[slug]/page.tsx:93`, `countdown.tsx:73`); `Reveal` hides content at opacity 0 until intersection, so find-in-page and print can miss it.
- **Mitigation present:** `MotionConfig reducedMotion="user"` and the global reduce rule are correct.
- **Fix:** Reveal 0.4 s, 12 px; arrow also reveals on `group-focus-visible`; pulse only when status is live and respect `motion-reduce:animate-none`.
- **Verify:** DevTools "Emulate prefers-reduced-motion": nothing moves; tab to an offer row: the arrow shows.

### DS-16 P3. New-tab links announce themselves 3 times in 22
- **Where:** 22 `target="_blank"`, 3 with a screen-reader notice (`app-chrome.tsx:158`, `library-card.tsx:15`, one more).
- **Fix:** One `ExternalLink` component with the sr-only text and the icon.
- **Verify:** `rg 'target="_blank"' src` only inside that component.

### DS-17 P2. Title Case and voice
- **Where:** "Enter Arena", "View Your Dashboard", "Send Recovery Link", "Resume Application", "View Submission", "View Startup Page", "View Venture Profile", "View Public Profile Page", "Download Brochure (PDF)", "Register for Hackathon", "Join with 6-Digit Code", "Team Captain", "Anonymous Hacker" (`team-actions.tsx:291`). Plus `activate account & sign in` style mixes. Voice rule: sentence case, verb first, no marketing idiom.
- **Fix:** sentence case; "Enter Arena" becomes "Open hackathon"; "Anonymous Hacker" becomes "Member".
- **Verify:** copy review against `content/voice-tone.md`.

### DS-18 P2. Loading states missing on data pages
- **Where:** No `loading.tsx` for `/hackathons`, `/hackathons/[slug]`, `/hackathons/[slug]/gallery`, `/blog`, `/blog/[slug]`, `/dashboard/library`, `/dashboard/account`, `/dashboard/lab-booking` (and `[slug]`), `/dashboard/lab-staff` (and children), `/dashboard/community/*`, `/dashboard/judging/[slug]`, `/admin/labs/report`, `/admin/moderation/[id]`, `/` home.
- **Fix:** Add skeleton `loading.tsx` using `SkeletonGrid` and the new Section shell. Error boundaries are well covered (`(member)/error.tsx`, `(public)/error.tsx`, `(staff)/error.tsx`).
- **Verify:** Network throttled to Slow 3G: each of these routes shows a skeleton within the shell, with no layout shift on arrival.

---

## 2. Screen by screen

Format per finding: route, file:line, severity, expected, actual, fix, verify.

### Signed-in home: `/dashboard`

**DB-01 P1. The greeting out-sizes the lead.**
- `dashboard/page.tsx:68` h1 `size="display"` (up to 72 px). The lead is the NextStepCard whose h2 is forced to `text-3xl md:text-5xl` (`next-step-card.tsx:30`, 30 to 48 px). So the page greets at 72 px and the thing the member should do is smaller.
- Expected: one thing leads, and it is the next step.
- Fix: greeting uses `Heading size="page"` (DS-06), NextStepCard h2 at `title` or `display`. Greeting sits above in a compact identity row.
- Verify: at 1280 the largest type on the page is inside the NextStepCard.

**DB-02 P1. Empty state inside a card is 448 px tall (residual, 1 Dec #6).**
- `student-view.tsx:238-248`: `EmptyState` default size inside a `rounded-2xl` card, `className="border-none shadow-none"` is passed but the component's `border border-dashed` plus `bg-paper-soft` remain, giving a box in a box. `empty-state.tsx:35` default `py-20 md:py-28` (160 to 224 px each side) before the heading.
- Fix: `size="compact"` (and change compact to `py-6 md:py-8` with a one-line layout when nested: heading, one sentence, inline link). Add an `inline` variant with no border or background.
- Verify: `/dashboard` for an Exploring student with no tagged events: section is under 160 px tall.

**DB-03 P2. Sections use four different surfaces.** Applications panel (`student-view.tsx:144`, `rounded-2xl shadow-sm`), Explore tiles (`LinkCard !p-5`, square), event tiles (`LinkCard !p-4 ... hover:shadow-xs`), Community (`dashboard/page.tsx:101`, `rounded-lg`, no shadow). See DS-01.

**DB-04 P2. Explore section is two equal links under a bold h2** (`student-view.tsx:195-219`); it adds no information beyond the rail. Fold Hackathons and Lab booking into the recommended-next-step logic, or turn them into a single quiet row.

**DB-05 P3. Journey stripe** (`student-view.tsx:114-134`): five 32 x 6 px bars with `title`; the sr-only text is good. Done is green, current is oxblood, upcoming is hairline; done versus current relies on colour plus position. Add a shape difference (current is taller) so it passes "no colour only".

### Hackathons: `/hackathons`, `/hackathons/[slug]`, gallery

This is the least system-aligned area of the app (written in a different idiom: `rounded-2xl`, `shadow-xs`, `text-xs`, "Arena", "hackers").

**HK-01 P2. `text-[var(--text-body)]` is an ambiguous Tailwind class** (`hackathons/page.tsx:30`, `[slug]/page.tsx:111`). Tailwind v4 cannot tell a font-size from a colour for a bare `var()`, so it can emit `color: var(--text-body)` (invalid, falls back to inherit) and no size. The paragraph then renders at the inherited size. Fix: `text-[length:var(--text-body)]`. Verify: computed font-size of that paragraph is 18 px at 1280.

**HK-02 P2. No lead on the list page.** Three equal feature tiles (`page.tsx:38-68`) with `h2` headings sit before the real list and its own h2 ("Active Tournaments", `:74`), so the outline reads "Campus Maker Labs Fast-Track, Frictionless Team Assembly, Transparent Rubric Judging, Active Tournaments". The page's job (find a hackathon) is below marketing. Fix: list first; collapse the three tiles to one line of facts or move to the detail page; make them `h3` if kept.

**HK-03 P1. Empty state sends an anonymous visitor to a dashboard (residual, 1 Dec #10).** `page.tsx:84-97`: hand-built block, `h3` under an `h1` with no `h2` between, CTA "View Your Dashboard" to `/dashboard` (login wall for anonymous). Expected: `EmptyState` with "Follow for updates" (signed out: `/signup`; signed in: profile). Verify signed out and signed in.

**HK-04 P1. Form labels are not tied to inputs and messages are silent.** `submission-form.tsx:218,232,246,261,275,288,301,315,329` and `team-actions.tsx:362,412,425,438` render `<label>` as a sibling of `<Input>` with no `htmlFor`/`id` and no nesting, so the inputs have no accessible name (WCAG 1.3.1, 3.3.2, 4.1.2). Required fields are marked "Project Title *" while `Field` marks the optional ones, so one app uses both conventions. Error and success boxes at `team-actions.tsx:201-210`, `submission-form.tsx:204-213` have no `role`. Fix: use `Field` + `Input`/`Textarea`/`Select` everywhere in these files and `Alert` (DS-05). Verify: axe (`label`, `aria-live`); VoiceOver reads each field name; submit with an error and hear it.

**HK-05 P2. Status badge lies.** `hackathons/page.tsx:113-115` and `[slug]/page.tsx:91-93` always render a green pulsing dot with `status.toUpperCase()` (raw enum such as `JUDGING`, `CLOSED`) regardless of state. A closed hackathon looks live. Fix: map status to label and tone via `StatusBadge` (exists in `ui/status-badge.tsx`); pulse only for `open`; use real labels. Verify: closed and judging fixtures.

**HK-06 P3. Detail page is 1 h1 plus about 12 rounded-2xl panels at 12 px** (`[slug]/page.tsx` 28 `text-xs`, 18 `font-bold`). Bold is used for everything so nothing is bold. Rebuild on `Card` variants and `Heading` tiers; give each panel an h2.

**HK-07 P3. Fake icon.** `team-actions.tsx:237-239` a bare "T" in a tinted square. Replace with the Icon set (`users`).

**HK-08 P3. "Copied" is not announced** (`team-actions.tsx:269-276`; only a `title` attribute names the button). Add `aria-live="polite"` text and an accessible name that includes the code.

### Programs and events lists: `/programs`, `/events`, also startups, mentors, resources (pattern, not read)

**LS-01 P2. Card markup is copy-pasted.** `programs/page.tsx:51-77` and `events/page.tsx:60-86` are the same skeleton (header strip, Heading override, `font-light` 14 px summary, mono 12 px footer, caps CTA). Startups, mentors and resources lists follow the same shape (grep). Extract `ListingCard` with slots (`badges`, `title`, `summary`, `meta`, `cta`).

**LS-02 P2. `font-light` 14 px summary text** (`programs/page.tsx:65`, `events/page.tsx:74`, `about`, home offer rows `page.tsx:125`) at weight 300 in `ink-soft`: thin strokes at small size read faint, especially on a white card on parchment with grain. Use regular weight.

**LS-03 P2. Nothing leads in a grid of seven identical cards (residual, 1 Dec #5).** All cards put the status badge and stage chip on the first line, then the same shape. Surface the one fact that differs (closing soonest, next cohort date) as the card's first line and sort by it; give the first open program a larger card.

**LS-04 P3. Caps plus wide tracking at 12 px** for the CTA and the "Showing N programs" line (`programs/page.tsx:46,74`, `events/page.tsx:55,83`). The tracking (0.1 to 0.2em) and mono make them read as decoration; the prior audit raised it. Use sentence-case 14 px link text with the arrow icon.

### Program detail: `/programs/[slug]`

**PD-01 P2. Orphan "Ready?" heading on desktop (residual, 1 Dec #4).** `programs/[slug]/page.tsx:177-184`: the h2 is always rendered, the CTA under it is `lg:hidden`, and the real CTA is in the sticky aside (`:187-191`). At 1024 and up the page ends on a bare "Ready?" heading with nothing beneath it. Fix: hide the whole section at `lg`, or end the page with a closing summary line plus the CTA.

**PD-02 P2. FAQ disclosure has no visible affordance.** `:166-171` `<summary className="cursor-pointer list-none ... marker:content-none">` removes the marker and `group` is declared but no icon or rotation is built. Sighted users cannot tell the rows open. Add a chevron icon that rotates on `group-open`, `min-h-11`, a visible focus ring.

**PD-03 P3. Sticky offset.** `:188` `sticky top-24` is 12rem with this spacing unit; the public header is 4.5rem. If the intent was 6rem, the aside sits 96 px lower than needed and leaves a gap under the header. Confirm intent; likely `top-12`.

### About: `/about`

**AB-01 P2. Table scrolls sideways with no cue or keyboard stop.** `about/page.tsx:230-231`: `overflow-x-auto` around a table `min-w-80` (40rem) at 390 px. No edge fade, no `tabIndex`, no region label, and `<th>` has no `scope` (`:234`). Sighted users lose the third column; keyboard users cannot scroll it (WCAG 2.1.1). The staff `report-table.tsx` already does the keyboard part (`role=region`, `tabIndex=0`, label) but not the visual cue. Fix: reuse `ui/Table` (cards under `sm`), add `scope="col"`, and add an edge-shadow cue. Verify: at 390 the table is cards; at 640 a fade is visible.

**AB-02 P3. Five-year goals band** uses `Section className="... bg-ink ..."` and `text-[var(--color-signal-on-ink)]` correctly, but then forces `text-3xl md:text-4xl` over display (DS-07) and `font-light` 16 px at 70 percent paper on ink (reads fine, 8.6:1). Only the type mix needs aligning.

### Public home: `/`

**HM-01 P2. "What KNEST offers" is five equal rows with a decorative 30 percent numeral.** `page.tsx:105-134`: numerals use `text-signal/30` (about 1.6:1; decorative, but they carry order). The arrow is `opacity-0` until hover and `hidden md:block`, so touch and keyboard users never see that rows are links. Heading overrides the display size (DS-07). Give the first row (Programs) more weight, show the arrow always, and drop the numerals or raise them to 3:1.

**HM-02 P3. Double wrapper on the closing band** (`page.tsx:157-160`): a `div bg-ink` around `<Section inverted>` with `!py-0`. Use one `Section inverted`.

**HM-03 P3. Closing "Browse programs" link** on ink has no dedicated focus style, so it falls back to the global oxblood outline (`globals.css:46`), which measures about 1.3:1 on `#0d1321`. The same applies to every link inside an inverted `Section` (about, ecosystem, the-journey, site-footer). The shell and `next-step-card` do this correctly with `outline-[var(--color-paper)]`. Fix: scope `:focus-visible { outline-color: var(--color-signal-on-ink) }` inside `.bg-ink` / `[data-surface="ink"]`. Verify: tab through the footer; ring contrast at least 3:1.

### Signed-in lists: `/dashboard/applications`, `/dashboard/events`, `/dashboard/library`

**ML-01 P2. "Nothing here yet" is the heading** (`applications/page.tsx:23`, `events/page.tsx:29`) and `library/page.tsx:130`. Voice rule: empty states say what belongs here and the first action. "No applications yet" with "Browse programs" as the action would pass; the body is fine. Also each is a full-height EmptyState under a 72 px h1 (DS-06, DB-02).

**ML-02 P2. Past events dimmed with `opacity-70`** (`events/page.tsx:69`): see DS-12.

**ML-03 P3. Back-link "Dashboard" with `←`** on `library/page.tsx:49-53` duplicates the rail and bottom tab (Home). On shell pages drop it; on deep pages use `BackLink`.

**ML-04 P3. A fourth card style:** `LibraryCard` (`library-card.tsx:34`) uses `border-line-strong`, `p-3`, no radius; Cards use `border-line`, `p-6`. See DS-01.

### Staff console: `/admin/*`

**ST-01 P2. Members list is heavy rows with four boxed controls each** (`admin/members/page.tsx:74-89`, `member-actions.tsx`); sixteen members is sixteen cards. Residual from 1 Dec #8: use `ui/Table` (it exists and is used by two staff pages), one inline select with confirm, danger trigger (DS-03). Raw enum text `staff: reviewer role` uses `replace(/_/g,' ')` (`members/page.tsx:83`, `audit/page.tsx:50,90`, `overview/page.tsx:91`, `moderation/[id]/page.tsx:128`); add `humanize()` with a labels map.

**ST-02 P3. Admin filter forms use raw inputs** (`members/page.tsx:45-53` and `audit`, `applications`, `labs/departments`): `h-[var(--control-height-lg)] min-h-[44px] rounded-sm` with a different border radius than `Input`. Replace with `Input`/`Select` and a shared `FilterBar` (one exists in `ui/filter-bar.tsx`, unused by these).

**ST-03 P3. Overview figures** (`overview/page.tsx:11-18`): secondary counts are `text-2xl` in `ink-soft`, so a zero and a 40 look the same. Fine as secondary; link affordance is the hover border only. Add a visible chevron icon and `focus-visible` (global outline covers focus).

### Auth: `/login`, `/signup`, `/reset`, `/verify`

**AU-01 P3. Placeholder `you@kiit.ac.in`** still on login (`login-form.tsx:111`) and signup (residual, 1 Dec #14): investors and partners sign in here. Use `you@example.com`.

**AU-02 P3. "Forgot password?" is `text-xs`** (`login-form.tsx:124`, 12 px, underline only on hover). It is a standalone link; give it `--text-small` and a persistent underline.

**AU-03 P3. Hand-rolled error box** (`login-form.tsx:144-152`): one of the 35 (DS-05).

**AU-04 P3. Cover frame** `rounded-[1.5rem]` (`(auth)/layout.tsx:55`) is off-token; use `radius-lg`.

### Apply flow: `/apply/[program]`

**AP-01 P1. File drop zone has no visible focus.** `application-form.tsx:549-571`: the `<input type="file" class="sr-only">` is focusable, but the surrounding `<label>` has no `focus-within` style, so a keyboard user tabs to an invisible control (WCAG 2.4.7). Dashed border uses `--color-line` (1.2:1) for an essential control (1.4.11). Fix: `focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-signal`, `border-line-strong`. Verify: Tab to the field: a ring is visible; axe 1.4.11.

**AP-02 P2. Question options use the old tile** (`application-form.tsx:8`): see DS-04.

**AP-03 P3. Back and Edit are text buttons with `←`** (`:444,605`); use `BackLink`/Button `link`.

### Contact: `/contact`

**CT-01 P3. Bare form with no direct email or response time (residual, 1 Dec #13).** `contact/page.tsx:20-27`. Add a side note with the contact desk and expected reply time already shown on About. Honeypot label (`contact-form.tsx:85`) is correctly hidden.

### Shell (signed-in chrome)

Good: skip link, drawer focus trap, 44 px targets, `aria-current`, safe-area, area tag for staff. New items only:

**SH-01 P3. Account menu is a disclosure with no arrow-key model** (`app-chrome.tsx:114-166`). Acceptable as a disclosure; add `aria-haspopup` omitted correctly. Document that it is a disclosure and not `role=menu`, and close it when focus leaves (currently only on pointer outside and Escape).

**SH-02 P3. Shell footer plus rail Privacy/Terms duplicate** (`:283-287`, `:334-337`). Keep one.

### Pages not read, flagged by pattern

- `/dashboard/account` (`profile-editor.tsx`): `rounded-2xl` panels, `size-6` (48 px) remove-chip button inside a `min-h-6` chip, `text-xs` helpers. Apply DS-01 and DS-08.
- `/dashboard/judging/[slug]` (`judge-scorecard.tsx`): `rounded-2xl/xl` panels, `✓ Scored` glyph, raw `GitHub Repository ↗` links with `target=_blank`; apply DS-09, DS-16.
- `/dashboard/lab-staff/*`: labels wrap inputs correctly (good), but raw `<select>`/inputs styled by hand (`controls.tsx` 20+ times); use `Field`.
- `/ecosystem`, `/invest`, `/get-involved`, `/admissions`, `/the-journey`, `triple-helix.tsx`: equal-weight card grids, hard-coded hex in `triple-helix.tsx`, `font-bold uppercase tracking-` micro-labels (counts: about 15, admissions 10, journey 6). Prior 1 Dec #11 (raw enums, neon-green image `hero_neon.jpg`) is in the image set and not verified here.
- Community room (`components/community/*`): mostly consistent (`min-h-[44px]`, focus rings). Tester N3 already raised the safety-menu overlap.

---

## 3. What is working (keep)

- `Field` (label, hint, error with icon, aria wiring), `Button` busy state (spinner at full strength, `aria-busy`), `Carousel` (no autoplay, labelled slides, focusable track), `ChoiceRows`, `LinkCard` stretched-link pattern, shell drawer, `EmptyState` copy files, staff overview lead card, reduced-motion handling, `line-strong` for control borders.
- No emoji anywhere in `src`. No pixel-sized `text-[Npx]`. Every route has an error boundary through the group layouts.

## 4. Suggested order

1. DS-05 (Alert) and HK-04: closes the only real WCAG A failures (unlabelled inputs, silent errors). AP-01 with them.
2. DS-02, DS-03, DS-04: delete duplicate implementations.
3. DS-01 and DS-10 together (one Card, one padding scale), then DS-06 and DS-07 (h1 and heading tiers), DB-01, DB-02.
4. DS-09 (icons), DS-12, DS-13, HM-03 (focus on ink).
5. Screen-level items, then DS-14 lint rules so the drift cannot return: ban `rounded-(xl|2xl|3xl)`, `text-xs`, heading size overrides, raw `<button`, unicode arrows.
