# KNEST Design Vocabulary (Institutional Modern)

## Aesthetic Pillars
- **Warm & Sophisticated**: Evokes high-end academia, print editorial, and institutional weight.
- **Architectural**: Content is structured in clean grids with deliberate asymmetry.
- **Micro-Interactions**: Hover states are restrained (border shifts, underline reveals) rather than bouncy (`-translate-y`).
- **Anti-Slop**: Avoid generic SaaS templates. Use token-bound surfaces, crisp borders, and solid typography.

## Color Palette (Authoritative tokens in `src/styles/tokens.css`)
- **Paper (Background)**: `#f8f4e9` (`--color-paper`) — warm parchment.
- **Paper Soft**: `#ede4c9` (`--color-paper-soft`) — subtle recessed surface.
- **Paper Raised**: `#ffffff` (`--color-paper-raised`) — card and control surface.
- **Ink (Text/Invert)**: `#0d1321` (`--color-ink`) — deep oxford navy-black for contrast.
- **Signal (Primary Accent)**: `#7a1f2b` (`--color-signal`) — deep oxblood red (`#6e1c27` hover).
- **Archive (Secondary Accent)**: `#7d5f18` (`--color-archive`) — institutional brass for data/ecosystem surfaces.
- **Borders**: `--color-line` (`#ddd0a8`, decorative) and `--color-line-strong` (`#8a7f5a`, 3:1 essential UI control boundary).

## Typography
- **Display / Headings**: `Fraunces` (`--font-display`) — variable serif with optical-size range for page titles and editorial headings.
- **Body / Interface**: `Instrument Sans` (`--font-text`) — clean, legible sans-serif for interface copy and labels.

## UI Patterns
- **Buttons**: Use `Button` / `ButtonLink` (`rounded-[var(--radius-md)]`, 3 height tiers: `sm`, `md`, `lg`, always 44px on touch).
- **Cards/Containers**: Use `Card` / `LinkCard` — `flat` (`rounded-none`) for public editorial grids, `panel` (`rounded-[var(--radius-lg)]` with `--shadow-raised`) for signed-in workspace panels.
- **Spacing**: `--spacing` is `0.5rem` (8px per unit); use explicit `rem` or tokens for small UI controls and icons (`size-[1rem]`, `h-[var(--control-height-lg)]`).
