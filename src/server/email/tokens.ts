/**
 * The email design tokens. Mail clients do not support CSS custom properties, so the brand values are written
 * out here as literals. They mirror src/styles/tokens.css and a unit test (tokens.test.ts) fails if the two drift,
 * so the site's token file stays the single source of truth.
 */
export const emailColor = {
  ink: '#0d1321', // ds-allow-hardcode: mirrors --color-ink
  inkSoft: '#2b3350', // ds-allow-hardcode: mirrors --color-ink-soft
  inkMuted: '#43415a', // ds-allow-hardcode: mirrors --color-ink-muted
  paper: '#f8f4e9', // ds-allow-hardcode: mirrors --color-paper
  paperRaised: '#ffffff', // ds-allow-hardcode: mirrors --color-paper-raised
  line: '#ddd0a8', // ds-allow-hardcode: mirrors --color-line
  lineStrong: '#8a7f5a', // ds-allow-hardcode: mirrors --color-line-strong
  signal: '#7a1f2b', // ds-allow-hardcode: mirrors --color-signal
  signalDeep: '#6e1c27', // ds-allow-hardcode: mirrors --color-signal-deep
} as const

/** Which token each email colour mirrors, for the drift test. */
export const emailColorSource: Record<keyof typeof emailColor, string> = {
  ink: '--color-ink',
  inkSoft: '--color-ink-soft',
  inkMuted: '--color-ink-muted',
  paper: '--color-paper',
  paperRaised: '--color-paper-raised',
  line: '--color-line',
  lineStrong: '--color-line-strong',
  signal: '--color-signal',
  signalDeep: '--color-signal-deep',
}

/**
 * Dark-mode surfaces, used only by clients that honour prefers-color-scheme (Apple Mail, iOS Mail, Outlook for Mac).
 * They come from the staff rail: the same ink family the product uses for its dark chrome.
 */
export const emailDark = {
  page: '#0d1321', // ds-allow-hardcode: the product's ink, used as a dark page
  card: '#161c2d', // ds-allow-hardcode: one step lighter than ink, for the card
  line: '#2b3350', // ds-allow-hardcode: mirrors --color-ink-soft
  text: '#f8f4e9', // ds-allow-hardcode: paper, as text on ink
  textSoft: '#d9d3c2', // ds-allow-hardcode: softened paper for body copy on the dark card
  accent: '#f2b6bd', // ds-allow-hardcode: mirrors --color-signal-on-ink
} as const

/** Type stacks. Web fonts are unreliable in mail, so these are system stacks that resemble the product's faces. */
export const emailFont = {
  display: "Georgia, 'Times New Roman', serif",
  text: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  mono: "'SFMono-Regular', Menlo, Consolas, monospace",
} as const

/** Spacing and size, in px because mail clients handle rem badly. A 4px base, like the product. */
export const emailSize = {
  width: 600,
  gutter: 32,
  gutterPhone: 20,
  radius: 8,
  buttonRadius: 6,
  heading: 24,
  headingPhone: 22,
  /** The 4px-based spacing steps the layout uses. */
  space8: 8,
  space12: 12,
  space20: 20,
  space32: 32,
  /** The label column of a details table, so every email lines up the same way. */
  labelColumn: 132,
  body: 16,
  small: 14,
  micro: 12,
} as const
