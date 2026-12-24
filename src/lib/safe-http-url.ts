/**
 * One scheme allowlist for every URL a person or an editor types and the site later links to (S-10).
 * Only http and https pass. `javascript:`, `data:`, `vbscript:` and anything else is refused, so a stored
 * value can never become a script link.
 */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

/** The URL to put in an href, or null when it is empty or not http(s). */
export function safeHttpUrl(value: string | null | undefined): string | null {
  return value && isHttpUrl(value) ? value.trim() : null
}

/** A Payload field `validate` function: empty is allowed (the field is optional), anything else must be http(s). */
export function validateHttpUrlField(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true
  return isHttpUrl(value) ? true : 'Enter a web address that starts with https:// or http://'
}
