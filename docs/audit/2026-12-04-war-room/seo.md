# SEO and discoverability, 2026-12-05

Limits of this pass: the agent had file read/edit tools only. No shell, so tsc and eslint were NOT run, and
the page inventory was audited from files read directly (not a full route crawl). Items marked "not verified"
need a follow-up.

## Changes made
1. New `src/lib/seo.ts`: `pageUrls(path)` (canonical + og:url from the single base in `src/lib/site-url.ts`),
   `jsonLd()` (escapes `<`), `organizationRef()`, `breadcrumbs()`.
2. `src/app/(public)/events/[slug]/page.tsx`: canonical, og title/description/url; JSON-LD `Event`
   (name, summary, startDate, endDate only if valid, location name only if set, organizer KNEST) + `BreadcrumbList`.
   No price, rating, availability or performer is asserted.
3. `src/app/(public)/blog/[slug]/page.tsx`: canonical, og type article with publishedTime; JSON-LD `Article`
   (headline, summary, dates, author or KNEST) + `BreadcrumbList`.

## Already correct (read, unchanged)
- `sitemap.ts`: all 17 static public paths, plus programs, events, mentors, startups, resources (with body) and
  blog slugs with CMS `updatedAt`; force-dynamic; failures degrade to static list; nothing private.
- `robots.ts`: disallows everything unless `SITE_INDEXING=on`; when on, allows `/`, blocks api, admin, dashboard,
  apply, onboarding, login, signup, verify, reset, and declares the sitemap. `proxy.ts` sends X-Robots-Tag
  noindex while off.
- Root metadata (`components/layout/site-document.tsx`): title template, description, `metadataBase`, og siteName,
  twitter summary_large_image; `opengraph-image.tsx` supplies a generated 1200x630 card (real image).
- `programs/page.tsx` has unique title and description.

## Findings not changed (outside edit scope or not verified)
- Hackathons are absent from the sitemap (no hackathon list function was located). Add the public hackathon
  slugs once the content loader is confirmed. Not verified whether `/hackathons` is public.
- Other listing pages (events, mentors, startups, resources, blog, about, contact, invest, get-involved,
  ecosystem) were not individually read: confirm each has a unique title/description and a canonical.
  `programs`, mentor, startup, resource and program detail pages still lack `alternates.canonical`; reuse `pageUrls()`.
- Organization/EducationalOrganization and WebSite JSON-LD not added: homepage has uncommitted edits by another
  agent. Add to `(public)/page.tsx` with `jsonLd()`. Add SearchAction only if a `/search` route exists (not verified;
  none is asserted).
- `metadataBase` is computed at module load. If a page is statically prerendered at build, SITE_URL then bakes
  in the build-time value. Confirm SITE_URL is set at build as well as run time, or the canonical host may be
  wrong in static HTML.
- `SITE_INDEXING` must be `on` in production or the whole site stays noindex (intentional gate).
- Event detail ICS link and "Finished" events remain indexable; acceptable. Consider noindex for long-finished events.
- Image alt text, heading structure (h1 once, no skips) and 404/redirect behaviour were not audited site-wide.
  Event and blog detail pages each have one h1 and h2 sections.
- CWV observations: `RootLayout` wraps everything in `MotionProvider` (client JS on every page); the performance
  agent owns this.

## Owner steps
1. Set `SITE_URL=https://www.kiitnest.com` at build and run time; set `SITE_INDEXING=on` only at launch.
2. Google Search Console: add a Domain property (DNS TXT record on kiitnest.com, via Route 53) or a URL-prefix
   property for https://www.kiitnest.com using the HTML-tag option; then submit
   https://www.kiitnest.com/sitemap.xml and request indexing for `/`.
3. Bing Webmaster Tools: import from Search Console, or verify with a CNAME/meta tag; submit the same sitemap.
4. Decide the apex vs www redirect (one host, 301) in CloudFront or the app; canonical already uses a single base.
5. Crawler-blocking checks (infra not read in this pass, per instructions): confirm the WAF has no bot-control
   rule blocking Googlebot/Bingbot, no geo-restriction that excludes the US, CloudFront does not return 403 for
   unknown user agents, and `/robots.txt` and `/sitemap.xml` are not cached stale (they are force-dynamic) or
   behind auth. Verify the origin returns the same HTML to crawlers (no cookie-gated redirect: signed-out users
   see `/` normally).
6. After launch, validate Event and Article pages in the Rich Results Test.
