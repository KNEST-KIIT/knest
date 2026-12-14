/**
 * A meta description cut at a word boundary, with an ellipsis when it had to be cut. Search results show about 155
 * characters; a longer description is cropped mid-word by the engine, and slicing by character count does the same.
 * Returns undefined for empty input so the page falls back to its layout description instead of an empty tag.
 */
export function clampDescription(text: string | null | undefined, max = 155): string | undefined {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!clean) return undefined
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.-]+$/, '')}…`
}
