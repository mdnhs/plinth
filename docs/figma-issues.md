# Figma issues and questions for the owner

## Typography

- **Caption weight (Foundations / Typography, node 117:899).** The style label says Regular, but the sample text renders Medium (500). Implemented as Medium (500) in `text-caption`. Owner: which is intended?
- **Mono line-height.** The Geist Mono styles list only size, no line-height. Implemented as `normal`.
- **Style count.** The Figma table lists 35 text styles (17 Bricolage Grotesque, 12 Manrope, 6 Geist Mono), not 40+. All 35 are implemented.

## Elevation and radius

- **Focus/ring alpha (resolved by owner ruling).** Figma shows only the green `rgba(34,197,94,0.3)`. `ring-focus` follows the accent (`color-mix(in srgb, var(--brand) 30%, transparent)` plus a `--ring` border colour); in the default green accent it computes to exactly the Figma value. `ring-focus-error` stays fixed `rgba(220,38,38,0.2)` with a `--destructive` border.
- **Radius vs shadcn.** `rounded-2xl` is now 16 px and `rounded-3xl` 28 px (Figma), replacing shadcn's 18 px and 22 px. `rounded-4xl` stays 26 px (shadcn, no Figma token). Existing shadcn components that use 2xl/3xl change by 2 to 6 px.
- **Verified against analysis.md only.** Values were not re-read from Figma nodes 118:2, 118:92, 118:130 (get_design_context is slow); `analysis.md` is the source.

## Navigation and layout components (Task 7)

- **Text box widths are whole pixels in Figma.** Figma rounds text boxes up ("Link" 13px Medium is 25 px, Nav Link Active "Link" 14px SemiBold is 28 px), Chrome keeps fractional widths (24.47, 27.02, and about 79.x for "View details"). Strict tests accept a natural width in (Figma width - 1, Figma width]. The gallery fixtures pin the Figma whole-pixel width (`min-w`) so the visual layer compares like with like.
- **Focus ring spread is not in the Figma render.** The Focus variants (Nav Link 60:368, Text Link 64:1538) list the `Focus/ring` style (3px spread, `#22C55E4D`) and their exported size includes it (57x52 and 108x27), but the exported PNGs show only the 1px ring border (and the design-context code says spread 0). Implemented as the project `ring-focus` (3px accent ring plus 1px border); the visual baseline comparison uses a fixture without the shadow, the shadow itself is asserted on its computed value.
- **Focus border and layout.** Figma's Focus nodes are 2px larger than Default (1px border). `ring-focus` adds that border on focus; the components take `-1px` margin on focus so neighbours and text do not move.
- **Text Link icon sits at y=1.5.** Figma centres the 16px icon in the 19px line (1.5px); Chrome snaps it to 2px. The gallery fixture compensates with a 0.5px translate for the pixel comparison; the component does not.
- **Section Header props follow Figma (owner ruling).** The component properties are title, suffix (hidden by default), subtitle, actionLabel/showAction, showSubtitle, showSuffix; the code API is `SectionHeader({ title, suffix?, subtitle?, action?: { label, href } })`. The plan's `eyebrow`/`description` names are not used. The Action is the Text Link (Label/Strong foreground, 16px arrow, gap 4); there is no Figma variant for suffix or action shown, so those are checked by the strict layer only.
- **Nav Link vertical padding is 13px, not a spacing token.** Figma pads 13px (44px box around the 18px line); `py-[13px]` keeps the exact value. Owner: add a token or change the design to 12/14px?
- **Divider / Hatch has a 1px border row at the top and bottom in the render** (rows 0 and 23 of the exported PNG are `#E4E4E7`, token `border`), which the SVG asset (tint `#F4F4F5` plus `#D4D4D8` lines every 8px) does not contain. Implemented with both rows. Also: Chrome draws an exact 1px-wide diagonal as an un-anti-aliased hairline, so the pattern uses `stroke-width` 1.01 to match the Figma pixels.
