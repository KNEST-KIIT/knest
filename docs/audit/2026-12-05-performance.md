# Performance pass, 2026-12-05

Scope: Core Web Vitals, bundle size, images and fonts, caching, client boundaries, public-page DB hot spots, container size. Another agent owns the SEO files; none were touched.

## Measured

| Metric | Before | After |
|---|---|---|
| `public/` directory (copied into the Docker image by `postbuild`) | 29 MB (28.3 MB tracked images/PDF) | 22.4 MB (12 unreferenced files removed, about 6.6 MB) |
| Client JS+CSS, all of `.next/static` (162 files) | 5015 KB raw, 1447 KB gzip | 5015 KB raw, 1447 KB gzip (unchanged: no client code was touched) |
| Client-component chunks, homepage / programs / about / events / login | 79 / 73 / 79 / 73 / 72 KB gzip | not re-measured, see below |
| Homepage DB queries per visit | 10 `payload.count` queries uncached, plus 1 blocking analytics insert | counts cached 5 min (expired by any CMS edit); analytics insert still blocking on the homepage (file off limits) |
| Detail pages (programs, resources, startups) | analytics insert awaited before render completes | insert runs after the response |

The "before" figures come from the existing `.next` build of 2026-12-04 03:10 (newer than HEAD). The "after" build did not finish: `next build` compiled (63 s) and then failed type-checking on `src/lib/seo.test.ts(24,12): TS2532 Object is possibly 'undefined'` (`list.itemListElement[1].item`), a file the SEO agent owns. `npx tsc --noEmit` reports only that error. The failed build also removed the previous `.next/BUILD_ID`, so rebuild once the SEO agent fixes it. My changes are server-side or config only, so the client bundle is expected to stay at the figures above.

## Changes made (all uncommitted)

1. `next.config.ts`: `images.formats` is now AVIF then WebP, `minimumCacheTTL` 7 days (default was 4 hours, WebP only). Cache-Control `public, max-age=86400, stale-while-revalidate=604800` for `/images/*` and `/icons/*` (unhashed files previously revalidated on every page view).
2. `src/components/ui/logo.tsx`: added `sizes="112px"`. The logo is drawn 66-110 px wide on every page but was requested from a 741 px source at 750w / 1500w. The priority image on every page is now a small variant.
3. `src/server/content/ecosystem-counts.ts`: the ten homepage count queries now go through the existing `cachedRead` content cache (tag-expired by CMS edits, 300 s backstop). Failures are never cached: the cached read throws on any failed count, and the caller then falls back to the original tolerant read, so the CMS-outage behaviour is unchanged.
4. `src/server/analytics/track.ts`: new `defer` option and `trackPageView()` that writes the row with `after()` once the response is sent. Session and user are resolved before deferring (request APIs are not allowed inside `after`). Outside a Next request it writes inline. `track()` default behaviour is unchanged, so server actions and the `/api/analytics/track` route (read back by integration test 40) still write before returning.
5. `src/app/(public)/{programs,resources,startups}/[slug]/page.tsx`: the page-view call is now `trackPageView` (two lines each).
6. Deleted 12 unreferenced files from `public/` (grep over the repo found no reference): `images/hero_neon.jpg`, `hero_team.jpg`, `knest_logo.jpg`, `knest_logo@2x.png`, `knest_logo_white@2x.png`, `stage_brainstorming.jpg`, `stage_coding.jpg`, `stage_exploring.jpg`, `stage_mentoring.jpg`, `stage_validation.jpg`, `directors/suman-bhattacharya.png`, and `logo.jpg`. Caveat: CMS rows could point at one of these paths; `git checkout -- public` restores them.

Checks run: eslint on the touched files (clean), `vitest --maxWorkers=1 src/server/content src/components` (49 passed), tsc (only the SEO test error above).

## Open items (not done, with reason)

- **Every public page is dynamic.** `(public)/layout.tsx` calls `getSessionUser()`, so nothing is static or ISR and no `s-maxage` is possible. Biggest remaining win for TTFB and LCP, but it needs a design change (render the signed-in chrome on the client or in a separate layout). Risky, not attempted.
- **Homepage still awaits `track('landing_view')`** and `search/page.tsx` awaits `track`; both files were off limits or in flight. Switch to `trackPageView`.
- **framer-motion in the root layout** (`MotionProvider`, plus `Reveal` on 16 call sites). Moving to `LazyMotion` with `m` components saves roughly 10-15 KB gzip on every page, but `the-journey.tsx` uses `layoutId` (needs `domMax`), and the behaviour cannot be checked without visual testing. Worth a separate change. `the-journey`, `journey-selector`, `directors` and `triple-helix` could also be `next/dynamic` imported below the fold.
- **Fonts**: Fraunces loads 4 weights plus italic, all preloaded on every page. Splitting the italic into its own declaration with `preload: false` would drop one preload.
- **`public/knest-brochure.pdf` is 14 MB** and sits in the image. Serve it from S3/CloudFront and link there.
- **Source photographs are 0.5-0.9 MB JPEGs** and `miten-mehta.png` is 704 KB. Re-encode at the largest displayed size (about 1600 px) to cut optimiser CPU on first request; AVIF encoding is slower on a small instance, so watch CPU after the first deploy.
- **`next build` emits a CSS warning** for `pb-[calc(4rem+env(safe-area-inset-bottom))]` (a Tailwind class being parsed as `env(...)`); the padding may be dropped. Check visually.
- Dead dependencies: not audited with a tool (no `knip`/`depcheck` installed). `lighthouse`, `playwright` and `@axe-core/playwright` are devDependencies and do not reach the runner image.
- Docker: the runner stage already copies only `.next/standalone`; `.dockerignore` excludes docs, tests, infra. The final image size was not measured (no Docker on this host run).
