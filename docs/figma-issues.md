# Figma issues and questions for the owner

## Typography

- **Caption weight (Foundations / Typography, node 117:899).** The style label says Regular, but the sample text renders Medium (500). Implemented as Medium (500) in `text-caption`. Owner: which is intended?
- **Mono line-height.** The Geist Mono styles list only size, no line-height. Implemented as `normal`.
- **Style count.** The Figma table lists 35 text styles (17 Bricolage Grotesque, 12 Manrope, 6 Geist Mono), not 40+. All 35 are implemented.

## Elevation and radius

- **Focus/ring alpha (resolved by owner ruling).** Figma shows only the green `rgba(34,197,94,0.3)`. `ring-focus` follows the accent (`color-mix(in srgb, var(--brand) 30%, transparent)` plus a `--ring` border colour); in the default green accent it computes to exactly the Figma value. `ring-focus-error` stays fixed `rgba(220,38,38,0.2)` with a `--destructive` border.
- **Radius vs shadcn.** `rounded-2xl` is now 16 px and `rounded-3xl` 28 px (Figma), replacing shadcn's 18 px and 22 px. `rounded-4xl` stays 26 px (shadcn, no Figma token). Existing shadcn components that use 2xl/3xl change by 2 to 6 px.
- **Verified against analysis.md only.** Values were not re-read from Figma nodes 118:2, 118:92, 118:130 (get_design_context is slow); `analysis.md` is the source.
