# Figma tokens: extra set (used by components, absent from the Themes frame)

Resolved on 2026-11-24 through the local Figma desktop MCP. Light values come from `Foundations · Color` (node `117:672`, `get_design_context` fallbacks). Dark values come from the Dark screens `2062:46856`, `2062:48871`, `2062:50880`, `2062:61259` and slide `2038:3190`, where those tokens are rendered. A Dark value that no Dark node renders is marked `OPEN`: it is never derived. Such a token is declared only in `:root`, so in Dark mode it inherits the Light value until the owner supplies the Dark value.

`chart-heat-1..4` and `accent` also follow the Accent mode (see `scripts/figma/build-tokens-css.mjs`); the hex shown is the Green mode.

| Token | Light | Dark | Source |
|---|---|---|---|
| accent | `#f4f4f5` | `#27272a` | shadcn `accent` (hover surface), `2062:46856` |
| overlay | `#18181b` | OPEN | Scrim, 40-45% layer opacity. No Dark node renders it |
| success-strong | `#15803d` | `#4ade80` | `2062:50880` |
| warning-border | `#fde68a` | OPEN | No Dark node renders it |
| destructive-muted | `#fee2e2` | OPEN | No Dark node renders it |
| destructive-strong | `#b91c1c` | OPEN | No Dark node renders it |
| primary-hover | `#27272a` | `#e4e4e7` | Button Primary Hover `59:371` (a literal in Figma, not a style). Dark PROPOSED (not in Figma), see below |
| primary-pressed | `#000000` | `#d4d4d8` | Button Primary Pressed `59:381` (a literal in Figma). Dark PROPOSED (not in Figma), see below |
| destructive-disabled | `#f87171` | OPEN | Button Destructive Disabled `85:705` fill (a literal in Figma, shown at 50% opacity) |
| chart-heat-0 | `#f4f4f5` | OPEN | No Dark node renders it |
| chart-heat-1 | `#86efac` | `#14532d` | `2062:46856` (Blue Dark `2062:61259`: `#1e3a8a`) |
| chart-heat-2 | `#4ade80` | `#15803d` | `2062:46856` |
| chart-heat-3 | `#22c55e` | `#22c55e` | `2062:46856` |
| chart-heat-4 | `#15803d` | `#4ade80` | `2062:46856` |
| tint-blue | `#dbeafe` | `#062042` | Messages inbox Avatar fill `116:5621` (a literal in Figma, not a style; OD-256). Dark PROPOSED (not in Figma), see below |

## PROPOSED Dark values (Task 8, owner to confirm)

`primary-hover` and `primary-pressed` exist in Figma only as Light literals (`#27272a`, `#000000`) on the Primary Button. Dark `--primary` is `#fafafa`, so inheriting the Light value would put dark grey under `--primary-foreground` `#18181b` text. The Dark values `#e4e4e7` (zinc 200) and `#d4d4d8` (zinc 300) are a mirrored "one step darker" proposal, NOT read from Figma.

`tint-blue` (the Messages avatar fill, OD-256) is a Light literal `#dbeafe` (Tailwind blue 100) in `116:5621`; no Dark node draws it. The Dark value `#062042` is hue 214 at the saturation and lightness of `warning-subtle` Dark `#422006` (83%, 14%), so the four avatar tints keep one weight in Dark. NOT read from Figma.

## OPEN (ask the owner)

Dark values for `overlay`, `warning-border`, `destructive-muted`, `destructive-strong`, `destructive-disabled`, `chart-heat-0`.
