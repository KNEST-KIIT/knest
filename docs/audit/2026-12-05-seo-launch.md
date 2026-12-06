# SEO and launch readiness, 2026-12-05

Builds on `docs/audit/2026-12-04-war-room/seo.md`. All edits are uncommitted.

## What changed

Earlier in-progress work, finished and verified:
- `src/lib/seo.ts`: `pageUrls`, `jsonLd` (escapes `<`), `organizationRef`, `breadcrumbs`. This pass adds `siteName` and
  `locale` to the Open Graph block, because a page-level `openGraph` replaces the root one and would otherwise drop them.
- Event detail: canonical, OG, JSON-LD `Event` + `BreadcrumbList`. Blog detail: canonical, OG article, JSON-LD
  `Article` + `BreadcrumbList`. Only fields held on the record are emitted (no price, rating, availability, performer).

New in this pass:
- `src/app/(public)/layout.tsx`: every public page now carries a self-referencing canonical (`alternates.canonical: './'`,
  resolved against `metadataBase` and the page path, query strings dropped). This closes the gap of programs, mentors,
  startups, resources, hackathons and all listing/static pages having no canonical. Detail pages that set their own win.
- `src/app/(public)/page.tsx`: JSON-LD `Organization` (name, url, logo `/logo.png`, the page description) and `WebSite`
  with a `SearchAction` pointing at the real `GET /search?q=` form. No address, phone, social profile, rating or
  founding date is asserted. Title made `absolute`, because the layout template was producing "KNEST - ... - KNEST".
- `src/app/(public)/search/page.tsx`: `robots: noindex, follow` (unbounded query result pages).
- `src/app/sitemap.ts`: added `/hackathons` and every public hackathon slug (`listPublicHackathons`, which already
  excludes draft and archived), degrading to nothing on failure like the other lists.
- `src/app/robots.ts`: added `/auth` to the disallow list (OAuth completion). Existing rules unchanged.
- `src/lib/seo.test.ts`: 3 unit tests (canonical host, `</script>` escaping, breadcrumb numbering).

Already correct, read and left alone: root metadata and title template, generated 1200x630 OG card, robots default-deny
until `SITE_INDEXING=on`, `X-Robots-Tag: noindex` from `proxy.ts` while off, `/lab-device` noindex, global 404 (returns
404 status), unique title and description on every public page, exactly one h1 per page (home h1 comes from the hero,
policy pages from `PolicyDocument`), avatar images are decorative (`alt=""`) with the name rendered as text, content
images have meaningful alt.

## Verified

- `npx tsc --noEmit`: clean.
- `eslint` on all touched files: clean.
- `vitest run src/lib/seo.test.ts --maxWorkers=1`: 3 passed.
- Not run: `next build`, a live crawl, Rich Results Test. Rendered HTML (canonical tag, JSON-LD block, OG image
  inheritance when a page sets its own `openGraph`) is therefore not confirmed in a running server.

## Decisions

- No hreflang: single language (en, en_IN), no alternates exist. Adding it would assert pages that do not exist.
- 404 and redirects: unmatched URLs use the shared not-found (status 404). Host unification (apex vs www) is infra; see owner items.
- Hackathon detail titles read "X · KNEST Arena - KNEST" through the template. Left as is (copy decision, not SEO-critical).

## Go-live checklist

1. Set `SITE_URL=https://www.kiitnest.com` at build and at run time (canonicals and sitemap use it; static HTML bakes in the build value).
2. Set `SITE_INDEXING=on` in the release manifest. Until then robots.txt is `Disallow: /` and every response carries noindex. Do both together or neither.
3. Remove or open the private-first password gate (see owner items). A gated site returns an auth challenge to Googlebot and nothing is indexed.
4. After deploy, fetch and eyeball: `/robots.txt`, `/sitemap.xml` (hackathon and blog slugs present, no `/dashboard`, `/admin`, `/apply`), `view-source:/` for canonical, og:*, JSON-LD.
5. Confirm `curl -I https://www.kiitnest.com/` shows no `x-robots-tag: noindex` and `/search?q=x` has the robots meta noindex.
6. Run the Rich Results Test on the homepage, one event, one blog post. Run a Schema.org validator on the Organization/WebSite graph.
7. Confirm `https://www.kiitnest.com/opengraph-image` returns the card, and that an event page's og:image is still present (page-level openGraph can shadow the file convention; if missing, pass `images` in `pageUrls`).
8. Search Console: submit sitemap, inspect `/`, request indexing. Re-check Coverage after one week.

## Open owner items (not doable from code)

- Domain verification: Google Search Console Domain property via DNS TXT on kiitnest.com (Route 53), or the HTML-tag method.
  If the tag method is chosen, send the token and it can be added to `metadata.verification.google` (and `other` for Bing's `msvalidate.01`).
- Bing Webmaster Tools: import from Search Console or verify by CNAME/meta; submit the same sitemap.
- Remove the private-first password gate when going public (infra/edge setting; not in this repo's code path).
- Apex to www (or reverse) single 301 at CloudFront or DNS, and confirm the WAF does not challenge Googlebot/Bingbot, geo-block the US, or 403 unknown user agents.
- Google Business Profile: only if KNEST has a physical visitor-facing location. Owner must supply the real address, hours and phone; none is placed in structured data until then.
- Social profile URLs: supply official LinkedIn/Instagram/X links to add as `sameAs` on Organization. Not asserted today.
- Analytics and consent: choose the analytics product and a consent banner for India DPDP and any EU/UK visitors; load analytics only after consent. Current server-side event tracking is first-party only.
- Content: confirm the homepage description and per-page descriptions are the wording the owner wants shown in results; add a distinct `seo.description` in the CMS for events, blog and resources that currently fall back to the summary.
- Optional: a dedicated 1200x630 social image per event or article (CMS field) instead of the generic card.
