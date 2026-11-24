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
| chart-heat-0 | `#f4f4f5` | OPEN | No Dark node renders it |
| chart-heat-1 | `#86efac` | `#14532d` | `2062:46856` (Blue Dark `2062:61259`: `#1e3a8a`) |
| chart-heat-2 | `#4ade80` | `#15803d` | `2062:46856` |
| chart-heat-3 | `#22c55e` | `#22c55e` | `2062:46856` |
| chart-heat-4 | `#15803d` | `#4ade80` | `2062:46856` |

## OPEN (ask the owner)

Dark values for `overlay`, `warning-border`, `destructive-muted`, `destructive-strong`, `chart-heat-0`.
