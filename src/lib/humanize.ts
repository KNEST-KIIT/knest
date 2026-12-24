/** "under_review" becomes "Under review". For enum values shown to staff; never for free text. */
export function humanize(value: string | null | undefined): string {
  if (!value) return ''
  const words = value.replace(/[_-]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
