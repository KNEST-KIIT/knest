# Frontend audit, 2026-12-04 (war room)

Scope: `src/app`, `src/components`, `public/`, `next.config.ts`. Read-only. No build, test or dev server was run. ESLint was run on `src/components`, `src/app/(public)/hero.tsx` and `src/app/(public)/hackathons`, and it was clean. Not re-raised, as instructed: missing admin guards, the spacing unit.

Method for links: a script (`links.mjs`, kept in the session scratchpad) extracted every quoted internal path from `href`, `redirect`, `push`, `replace` and `Link` lines, normalised template placeholders, and matched each against the route tree (page.tsx and route.ts, route groups stripped, dynamic and catch-all segments) and `public/`.

## Summary

| Area | Result |
|---|---|
| Internal href cross-check | No dead internal links. The only unmatched path is `/admin`, served by the Payload catch-all `(payload)/admin/[[...segments]]`; my regex missed it, so it is a false positive. |
| Error boundaries | Present at group and section level, plus `global-error`. No gaps that would show a white screen. |
| Loading boundaries | Good on list pages. Gaps listed in F-09. |
| Forms | Auth, contact and application forms are sound. Hackathon submission and team forms have real a11y defects (F-03). |
| Images | `next/image` used with `sizes` almost everywhere. Exceptions in F-06. |
| Fonts | `next/font/google` with `display: swap` and a fallback stack. No CDN link tags. No finding. |
| Hydration | Client-only reads use `useSyncExternalStore` (welcome-note), so no mismatch there. Main risk is F-01. |

## Findings

### F-01 (P1) Hero headline and CTAs are invisible in server HTML until JS hydrates; delays LCP
- File: `src/components/ui/reveal-heading.tsx:25-32`, `src/components/ui/reveal.tsx:20-24`, used at `src/app/(public)/hero.tsx:13,21,28`.
- Repro: load `/` with JavaScript disabled, or throttle CPU 6x and watch first paint.
- Expected: the h1, subhead and CTAs are visible in the first HTML. Motion enhances them.
- Actual: `RevealHeading` renders each line at `initial={{ y: '100%' }}` inside an `overflow-hidden` wrapper, so the h1 is clipped out of view in the SSR output. `Reveal` renders `opacity: 0`. Nothing shows until framer-motion loads, hydrates and `useInView` fires, then a 0.8s animation runs plus a 0.4s to 0.6s delay on the CTAs. The h1 is the likely LCP element, so LCP is gated on hydration plus about 1s. If hydration fails or JS is blocked, the primary CTA never appears. Duration is 0.8s against the 500ms cap in the motion rules.
- Fix: on above-the-fold content, drop the hidden initial state. Use `initial={false}` for the hero, or a CSS keyframe entrance that is visible by default. Cap at 300ms. Keep `useInView` reveals for below-the-fold sections only.
- Verify: Lighthouse LCP on `/` before and after, plus a JS-disabled screenshot showing h1 and CTAs.

### F-02 (P2) framer-motion ships to every route through the root layout
- File: `src/app/layout.tsx` (imports `MotionProvider`), `src/components/motion-provider.tsx:3`. `package.json` has `framer-motion ^13.1.1`.
- Repro: build, open the bundle analyzer, and look at `/login`, `/admin/*` and `/lab-device`.
- Expected: motion code loads only where it animates (about 8 files: hero, journey, directors, triple-helix, reveal, reveal-heading, option-list, onboarding frame).
- Actual: `MotionProvider` imports `MotionConfig` at the root, so the framer-motion core lands in the shared client chunk for all route groups, including staff and kiosk pages that never animate.
- Fix: move `MotionProvider` out of the root layout into the public layout and the onboarding frame only. Alternatively use `LazyMotion` with `domAnimation` and `m.*` components, which cuts the bundle substantially.
- Verify: compare first-load JS for `/login` and `/admin/overview` before and after (`next build` output, to be run by someone with memory to spare).

### F-03 (P1) Hackathon submission and team forms: labels not associated, errors not announced
- Files: `src/app/(public)/hackathons/[slug]/submission-form.tsx:218-330` (8 `<label>` elements, 0 `htmlFor`, inputs have no `id`); `src/app/(public)/hackathons/[slug]/submission-form.tsx:171-181` (error and success are plain `<div>`s with no `role`); `team-actions.tsx` (9 labels, 0 live regions).
- Repro: open a hackathon page signed in, tab to "Project Title", and use a screen reader. Submit with a bad value and listen.
- Expected: each field exposes its name; errors are announced (`role="alert"`) and tied to the field (`aria-invalid`, `aria-describedby`). Other forms get this from `<Field>` in `src/components/ui/field.tsx`.
- Actual: unnamed inputs (fails WCAG 1.3.1 and 4.1.2), silent errors (4.1.3), and `text-xs` 12px labels. The `*` marker is the only required cue, and `noValidate` is absent so the browser shows its own unstyled messages in some paths.
- Fix: rebuild these forms on `Field` and `Input`, as `contact-form.tsx` and `decision-form.tsx` do. Add `role="alert"` on the error and `role="status"` on success. Use `LiveRegion` for the autosave status ("Autosaving...").
- Verify: axe on the page, plus a screen-reader pass; add a unit test that every input has an accessible name.

### F-04 (P2) `max-w-60` on error and search surfaces may cap content at 15rem
- Files: `src/components/errors/route-error.tsx:17`, `src/app/(public)/search/page.tsx:90`, `src/app/(public)/search/loading.tsx:8`.
- Repro: trigger any route error (every section `error.tsx` reuses `RouteError`), or open `/search` on desktop.
- Expected: a readable column, roughly 36 to 60 rem wide.
- Actual: if `max-w-60` resolves as spacing (60 x 0.25rem = 15rem, no `--container-60` is defined in `src/styles/globals.css`), the error block is 240px wide with `px-6`, leaving a 192px heading column, and the search field plus button squeeze into 240px. This looks like an artefact of the spacing-unit conversion you asked me not to re-raise, so I flag it only as a width symptom to confirm by eye, not as a unit issue. `max-w-52.5` in `dashboard/loading.tsx` and `mentors/loading.tsx` has the same shape.
- Fix: replace with an explicit token or rem value (for example `max-w-[40rem]`) after checking in the browser.
- Verify: screenshot an induced error and `/search` at 1280px.

### F-05 (P2) Root-level `Avatar` uses a raw `<img>` with no dimensions or lazy loading
- File: `src/components/ui/avatar.tsx:40`.
- Repro: any list of avatars (community members, inbox, threads, admin members).
- Expected: `loading="lazy"`, `decoding="async"`, explicit `width` and `height` so lists do not shift layout.
- Actual: size comes only from Tailwind classes, so the box is reserved by CSS (low CLS risk), but there is no lazy loading, so long member lists fetch every upload eagerly. Uploaded photos are not resized.
- Fix: add `loading="lazy" decoding="async"` and width/height from `SIZES`. Optionally serve a resized variant from `/api/profile/photo`.
- Verify: network panel on the members page shows deferred requests.

### F-06 (P2) Oversized static images and duplicate assets in `public/`
- Files: `public/images/*.jpg` (hero_bg_modern 944 KB, stage_* 680-910 KB each), `public/auth-cover.jpg` 814 KB, `public/knest-brochure.pdf` 14.7 MB.
- Duplicates: `public/logo.jpg` equals `public/images/knest_logo.jpg` (596009 bytes each); `public/logo.png` equals `public/images/knest_logo.png` (40605 bytes each); `public/icon-192.png` and `icon-512.png` duplicate `public/icons/`; `hero_bg.jpg`, `hero_neon.jpg`, `hero_team.jpg` and several stage_* files have no reference in `src` (only `hero_bg*.jpg`, `stage_01_exploring`, `stage_02_idea`, `stage_idea`, `stage_mvp`, `stage_scaling` are referenced).
- Expected: one copy per asset; originals under 300 KB or sourced at the right size.
- Actual: about 13 MB of images in the repo and Docker image, with `next/image` doing the delivery-size work at request time (which works, but the originals are heavy for cold starts and `output: 'standalone'`).
- Fix: delete the unreferenced and duplicate files after one repo-wide grep (including Payload seed data and CMS fields), recompress originals, and link the brochure from a CDN or host it outside the image.
- Verify: grep for each path before deletion; check build image size.

### F-07 (P2) `Reveal` and `RevealHeading` hide content in the markup site-wide, not just on the hero
- Files: `src/components/ui/reveal.tsx`, `reveal-heading.tsx`, used in `src/app/(public)/page.tsx:93` and `the-ecosystem.tsx` (4 uses).
- Repro: JS disabled, or `prefers-reduced-motion` with scripts blocked, scroll the home page.
- Expected: below-the-fold sections are readable without JS (progressive enhancement).
- Actual: every wrapped block is `opacity: 0` in SSR output. Crawlers that run no JS see empty sections, and a hydration error would blank them. `reducedMotion="user"` only removes transforms, so the fade still plays.
- Fix: same approach as F-01. Default visible, animate with CSS or `initial={false}` under `prefers-reduced-motion`. Also remove the BOM at the start of both files.
- Verify: view-source and no-JS screenshot show all text.

### F-08 (P3) Three separate icon implementations and two `HeartIcon`s
- Files: `src/components/shell/icons.tsx` (path map), `src/components/community/icons.tsx` (component per icon, wrapper `Svg`), `src/components/content/directors.tsx:81-110` (local Close, ArrowUpRight, Checkmark), `src/app/(public)/hackathons/[slug]/gallery/vote-button.tsx:8` (a second `HeartIcon`), `src/app/(member)/dashboard/account/account-methods.tsx:10` and `src/components/auth/google-button.tsx` (two Google logos). 18 files draw their own `<svg>`.
- Expected: one governed icon system (`components/icon-system.md`).
- Actual: duplicates drift (stroke 1.75 in shell, 2 in community) and add bytes.
- Fix: fold into `shell/icons.tsx` (or a shared `ui/icon.tsx`) and share one `GoogleMark`.
- Verify: grep shows a single definition per glyph.

### F-09 (P3) Loading boundary gaps
- Missing `loading.tsx`: `(staff)/admin/labs/report`, `(staff)/admin/moderation/[id]`, `(public)/blog`, `(public)/blog/[slug]`, `(public)/hackathons` and children, `(public)/contact`, `(member)/onboarding`, `lab-device`. `(public)` has no root `loading.tsx`, so these show nothing while the server component streams.
- Missing `error.tsx` at section level: staff audit/enquiries/labs/mail/members/moderation fall back to `(staff)/admin/error.tsx`, which is acceptable. `hackathons` falls back to `(public)/error.tsx`, also acceptable.
- Expected: a skeleton for every data-fetching page that can take over 300ms.
- Fix: add one `(public)/loading.tsx` and one `(member)/onboarding/loading.tsx` using `Skeleton`.
- Verify: throttle the network and navigate; skeleton appears instead of a frozen page.

### F-10 (P3) `target="_blank"` links to user-supplied URLs use `rel="noreferrer"` only
- Files: `hackathons/[slug]/submission-form.tsx:149-170`, `gallery/page.tsx:136-156`, `judge-scorecard.tsx:219-239`, `about/page.tsx:191`, `ecosystem/page.tsx:298`.
- Note: `noreferrer` implies `noopener`, so this is safe. The URL scheme is enforced by `src/server/hackathons/url-sanitize.ts` (http and https only), so the `javascript:` risk is closed. Recorded to show it was checked. No action beyond keeping the sanitizer test.

### F-11 (P3) Plain `<a>` used for internal navigation in a few places
- Files: `(member)/dashboard/community/(room)/intros/page.tsx:82`, `(public)/events/[slug]/register-button.tsx:68`, `(auth)/reset/confirm/page.tsx:23`, `(auth)/verify/page.tsx:31`, `(auth)/verify/confirm/page.tsx:22`, `lab-device/device-app.tsx:149`.
- Expected: `next/link` so navigation is client-side with prefetch.
- Actual: a full page load. Harmless for the auth and device cases, which arguably benefit from it (fresh CSRF and session); wasteful for the first two.
- Fix: switch the first two to `Link`.

### F-12 (P3) Large client components that could be split
- Files: `hackathons/[slug]/team-actions.tsx` (625 lines), `apply/[program]/application-form.tsx` (618), `lab-staff/[slug]/controls.tsx` (486; reads values with `document.getElementById` at lines 70-71, which is uncontrolled and bypasses React), `onboarding-flow.tsx` (421), `triple-helix.tsx` (396), `directors.tsx` (380).
- Expected: `'use client'` on interactive leaves only. Static copy such as the directors grid and triple-helix text can render on the server, with only the modal and animated parts as client islands.
- Actual: whole sections ship as client JS (103 `'use client'` files overall; no use of `next/dynamic` anywhere). No layout file is a client component, which is good.
- Fix: split static markup from the interactive part; lazy-load the directors modal and the lab-device QR scanner with `next/dynamic`. Replace `getElementById` reads in `controls.tsx` with refs or form data.
- Verify: first-load JS per route after split.

### F-13 (P3) Misc
- `src/app/(public)/page.tsx:45` uses `console.error` in a server component on a data failure; acceptable, but route it through the project logger.
- 253 uses of `bg-white`, `text-white` or `bg-black` utilities across `src/app` and `src/components` bypass the semantic tokens and will not follow dark mode. Hex values in `account-methods.tsx`, `opengraph-image.tsx`, `lab-device/*` are brand-mark or kiosk exceptions.
- `Logo` passes `priority` (`src/components/ui/logo.tsx:27`) while `hero.tsx` uses `preload`; pick one prop for Next 16 consistency.
- `key={i}` on static lists only (ok); `lab-staff/[slug]/controls.tsx:355` keys a dynamic list by index.

## Verified clean
- No `dangerouslySetInnerHTML` in `src/app` or `src/components`.
- Fonts: two families, self-hosted at build, `display: swap`.
- Turnstile script loads with timeout and retry.
- `Image` has `sizes` on every `fill` use found, and the hero uses `preload`.
- Forms using `Field` (login, signup, reset, contact, decision, application) have `noValidate`, `role="alert"` errors, pending state and disabled-until-hydrated fieldsets.
