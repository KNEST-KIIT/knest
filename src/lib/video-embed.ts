/**
 * Turns a pasted video link into an embeddable address, for YouTube and Vimeo only.
 *
 * A person who edits content pastes a normal link. Only two providers are allowed, only exact URL shapes
 * are accepted, and the video id is checked against a strict pattern before it is placed in the embed
 * address, so a pasted link can never put anything else on the page. YouTube is served from its
 * privacy-enhanced domain (no cookies until the video is played). Anything that does not match returns
 * null and the page falls back to a plain link.
 *
 * The two embed origins are also the only ones the Content-Security-Policy allows in frame-src
 * (src/server/security/csp.ts).
 */

export type VideoEmbed = { provider: 'youtube' | 'vimeo'; src: string }

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/
const VIMEO_ID = /^\d{6,12}$/

export const VIDEO_EMBED_ORIGINS = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com'] as const

export function toVideoEmbed(input: string | null | undefined): VideoEmbed | null {
  if (!input) return null
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:') return null
  const host = url.hostname.toLowerCase().replace(/^www\./, '')

  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0] ?? ''
    return YOUTUBE_ID.test(id) ? youtube(id) : null
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const [first, second] = url.pathname.split('/').filter(Boolean)
    const id = first === 'watch' ? (url.searchParams.get('v') ?? '') : first === 'embed' || first === 'shorts' || first === 'live' ? (second ?? '') : ''
    return YOUTUBE_ID.test(id) ? youtube(id) : null
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const parts = url.pathname.split('/').filter(Boolean)
    const id = host === 'player.vimeo.com' ? (parts[0] === 'video' ? (parts[1] ?? '') : '') : (parts[0] ?? '')
    return VIMEO_ID.test(id) ? { provider: 'vimeo', src: `https://player.vimeo.com/video/${id}` } : null
  }

  return null
}

function youtube(id: string): VideoEmbed {
  return { provider: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` }
}
