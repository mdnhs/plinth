# Figma tokens: Light, Dark and accent ramps

Resolved on 2026-11-24 from the `Foundations · Themes` frame (node `2062:14008`, page `01 · Foundations`) through the local Figma desktop MCP (`get_variable_defs` on each swatch). Machine-readable copy: `tokens.json`. Collections: "shadcn/ui" (Light, Dark) and "Accent" (Green, Blue, Violet, Orange, Rose).

## Semantic tokens (shadcn/ui collection)

| Token | Light | Dark |
|---|---|---|
| background | `#ffffff` | `#09090b` |
| foreground | `#09090b` | `#fafafa` |
| card | `#ffffff` | `#111113` |
| muted | `#f4f4f5` | `#27272a` |
| muted-foreground | `#63636b` | `#a1a1aa` |
| foreground-secondary | `#52525b` | `#d4d4d8` |
| border | `#e4e4e7` | `#27272a` |
| border-strong | `#d4d4d8` | `#3f3f46` |
| input | `#8a8a94` | `#71717a` |
| primary | `#18181b` | `#fafafa` |
| primary-foreground | `#fafafa` | `#18181b` |
| secondary | `#f4f4f5` | `#27272a` |
| surface-subtle | `#fafafa` | `#18181b` |
| app-background | `#efeff1` | `#000000` |
| ring | `#16a34a` | `#22c55e` |
| brand | `#22c55e` | `#22c55e` |
| brand-foreground | `#166534` | `#4ade80` |
| brand-subtle | `#f0fdf4` | `#052e16` |
| brand-muted | `#dcfce7` | `#14532d` |
| brand-border | `#bbf7d0` | `#14532d` |
| success | `#22c55e` | `#22c55e` |
| success-foreground | `#166534` | `#4ade80` |
| success-subtle | `#dcfce7` | `#052e16` |
| success-border | `#bbf7d0` | `#14532d` |
| warning | `#f59e0b` | `#f59e0b` |
| warning-foreground | `#b45309` | `#fbbf24` |
| warning-subtle | `#fef3c7` | `#422006` |
| destructive | `#dc2626` | `#ef4444` |
| destructive-subtle | `#fef2f2` | `#450a0a` |
| destructive-border | `#fecaca` | `#991b1b` |

## Accent ramps (Accent collection)

The `brand`, `ring`, `success`-independent brand tints and the heatmap follow the selected accent; `success` stays green.

| Step | green | blue | violet | orange | rose |
|---|---|---|---|---|---|
| 50 | `#f0fdf4` | `#eff6ff` | `#f5f3ff` | `#fff7ed` | `#fff1f2` |
| 100 | `#dcfce7` | `#dbeafe` | `#ede9fe` | `#ffedd5` | `#ffe4e6` |
| 200 | `#bbf7d0` | `#bfdbfe` | `#ddd6fe` | `#fed7aa` | `#fecdd3` |
| 300 | `#86efac` | `#93c5fd` | `#c4b5fd` | `#fdba74` | `#fda4af` |
| 400 | `#4ade80` | `#60a5fa` | `#a78bfa` | `#fb923c` | `#fb7185` |
| 500 | `#22c55e` | `#3b82f6` | `#8b5cf6` | `#f97316` | `#f43f5e` |
| 600 | `#16a34a` | `#2563eb` | `#7c3aed` | `#ea580c` | `#e11d48` |
| 700 | `#15803d` | `#1d4ed8` | `#6d28d9` | `#c2410c` | `#be123c` |
| 800 | `#166534` | `#1e40af` | `#5b21b6` | `#9a3412` | `#9f1239` |
| 900 | `#14532d` | `#1e3a8a` | `#4c1d95` | `#7c2d12` | `#881337` |
| 950 | `#052e16` | `#172554` | `#2e1065` | `#431407` | `#4c0519` |

## Extra tokens

Tokens used by components but absent from the Themes frame (`overlay`, `success-strong`, `warning-border`, `destructive-muted`, `destructive-strong`, `chart-heat-0..4`, shadcn `accent`) are in `tokens-extra.md`, including the Dark values still marked OPEN. `src/styles/tokens.css` is generated from `tokens.json` and `tokens-extra.md` with `node scripts/figma/build-tokens-css.mjs`.
