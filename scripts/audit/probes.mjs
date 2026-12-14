/**
 * In-page probes shared by the audit crawler (scripts/audit/crawl.mjs) and the layout integration tests
 * (tests/integration/13x-layout-*.test.ts).
 *
 * Each function runs inside the browser via page.evaluate, so it must be fully self-contained: no imports, no
 * references to anything outside its own body. They are plain JavaScript on purpose. A TypeScript build step can
 * inject helpers (such as __name) that do not exist in the page and make evaluate throw.
 */

/** Layout and accessibility facts about the page as it stands, for a report or an assertion. */
export function measurePage() {
  const visible = (e) => {
    const r = e.getBoundingClientRect()
    const s = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
  }
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible).map((e) => Number(e.tagName[1]))
  let headingSkips = 0
  for (let i = 1; i < headings.length; i++) if (headings[i] - headings[i - 1] > 1) headingSkips++

  // Controls under 24px either way (WCAG 2.5.8). Hidden and screen-reader-only controls do not count.
  const small = [...document.querySelectorAll('button,input:not([type=hidden]),select,textarea,[role=button],nav a,summary')]
    .filter(visible)
    .filter((e) => !e.closest('.sr-only'))
    .filter((e) => {
      const r = e.getBoundingClientRect()
      return r.height < 24 || r.width < 24
    })
    .map((e) => `${e.tagName}:${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('name') || '').trim().slice(0, 30)}`)

  // Text fields under 16px make iOS zoom the page on focus.
  const smallInputs = [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),select,textarea')]
    .filter(visible)
    .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length

  const base = parseFloat(getComputedStyle(document.querySelector('.app-density') || document.body).fontSize)
  const h1 = document.querySelector('h1')
  return {
    title: document.title,
    overflow: document.documentElement.scrollWidth - innerWidth,
    h1Count: headings.filter((x) => x === 1).length,
    headingSkips,
    smallTargets: small.length,
    smallSample: small.slice(0, 4),
    smallInputs,
    h1Ratio: h1 ? Number((parseFloat(getComputedStyle(h1).fontSize) / base).toFixed(2)) : null,
    imgNoAlt: document.querySelectorAll('img:not([alt])').length,
    emptyLinks: [...document.querySelectorAll('a[href]')].filter((a) => visible(a) && !(a.textContent || '').trim() && !a.getAttribute('aria-label') && !a.querySelector('img[alt]:not([alt=""])')).length,
    emptyButtons: [...document.querySelectorAll('button')].filter((b) => visible(b) && !(b.textContent || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('aria-labelledby')).length,
    hasMain: Boolean(document.querySelector('main')),
    bodyText: (document.body.innerText || '').length,
  }
}

/**
 * Text that is drawn outside the box it belongs to. This is the defect a "does the page scroll sideways" check
 * misses: a heading wider than its column is clipped by an overflow:hidden parent, the document never scrolls,
 * and scrollWidth equals clientWidth. So the probe measures where the glyphs actually land, skipping
 * screen-reader-only text and anything that deliberately truncates with an ellipsis or scrolls.
 */
export function findClippedText() {
  const out = []
  for (const e of document.querySelectorAll('h1,h2,h3,h4,h5,p,li,a,button,label,dt,dd,th,td,legend,summary,figcaption')) {
    const box = e.getBoundingClientRect()
    if (box.width === 0 || box.height === 0 || e.closest('.sr-only,[aria-hidden=true],.scroll-region,svg,nextjs-portal')) continue
    const style = getComputedStyle(e)
    if (style.textOverflow === 'ellipsis' || style.display === 'inline' || /auto|scroll/.test(style.overflowX)) continue

    let right = 0
    let left = Infinity
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || node.parentElement.closest('.sr-only,[aria-hidden=true],svg')) continue
      // Text that is transparent or hidden on the way down (a label that only appears on hover) is not on screen.
      let hiddenBelow = false
      for (let p = node.parentElement; p && p !== e.parentElement; p = p.parentElement) {
        const ps = getComputedStyle(p)
        if (ps.opacity === '0' || ps.visibility === 'hidden') hiddenBelow = true
        // A label that truncates with an ellipsis (the tab bar) is meant to be cut; the glyph rects still span the full text.
        if (ps.textOverflow === 'ellipsis' && /hidden|clip/.test(ps.overflowX)) hiddenBelow = true
      }
      if (hiddenBelow) continue
      // Trailing spaces are allowed to hang past the edge of a pre-wrap box; they are not visible text, so measure up to the last real character.
      const visibleLength = node.textContent.replace(/\s+$/, '').length
      if (visibleLength === 0) continue
      const range = document.createRange()
      range.setStart(node, 0)
      range.setEnd(node, visibleLength)
      for (const rect of range.getClientRects()) {
        if (rect.width > 0) {
          right = Math.max(right, rect.right)
          left = Math.min(left, rect.left)
        }
      }
    }
    if (!right) continue

    const over = right - box.right
    const underLeft = box.left - left
    // In a pre-wrap or pre-line box every wrapped line may end in a space that hangs past the edge, so those boxes get one space of slack.
    const slack = /pre/.test(style.whiteSpace) ? Math.max(2, parseFloat(style.fontSize) * 0.4) : 2
    if (over <= slack && underLeft <= slack) continue

    // Hidden until hover (an opacity-0 label inside a clipped frame) is not a defect.
    let invisible = false
    for (let p = e; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).opacity === '0') invisible = true
    if (invisible) continue

    let clipped = false
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/hidden|clip/.test(getComputedStyle(p).overflowX) && right > p.getBoundingClientRect().right + 1) {
        clipped = true
        break
      }
    }
    out.push(`${clipped ? 'clipped' : 'spills'} <${e.tagName.toLowerCase()}> by ${Math.round(Math.max(over, underLeft))}px: "${(e.textContent || '').trim().slice(0, 40)}"`)
  }
  return out.slice(0, 8)
}

/**
 * The elements that make the page wider than the window, innermost first, for a failure message that names the
 * culprit instead of just a pixel count. Anything inside a deliberate scroller is left out.
 */
export function findOverflowing() {
  const out = []
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('.sr-only,.scroll-region,[aria-hidden=true],svg,nextjs-portal')) continue
    const r = e.getBoundingClientRect()
    if (r.width === 0 || r.height === 0 || r.right <= innerWidth + 1) continue
    // Keep only the innermost offender of each chain: a parent is wide because its child is.
    if ([...e.children].some((c) => c.getBoundingClientRect().right > innerWidth + 1)) continue
    out.push(`<${e.tagName.toLowerCase()} class="${String(e.className).slice(0, 60)}"> right=${Math.round(r.right)} width=${Math.round(r.width)} "${(e.textContent || '').trim().slice(0, 30)}"`)
  }
  return out.slice(0, 5)
}
