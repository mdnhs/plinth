# Cover backgrounds: React Bits install notes

Researched 2026-11-24 for the 64 `Cover BG / ...` components in Figma (`docs/figma-design/nodes/03-components.md`, section `133:312`). Source: https://reactbits.dev/c/backgrounds. The project owner decided to use the real React Bits components as they are.

## Install method (verified)

React Bits publishes a shadcn registry. The suffix selects the flavor: `TS` or `JS`, then `TW` (Tailwind) or `CSS`. This project uses **`TS-TW`**.

1. Register it once in `components.json`:
   `"registries": { "@react-bits": "https://reactbits.dev/r/{name}.json" }`
2. Install one background: `pnpm dlx shadcn@latest add @react-bits/Aurora-TS-TW --yes`
3. The file is written to the shadcn `components` alias (currently `src/shared/components/<Name>.tsx`). Each background pulls in its own npm dependencies automatically.

Dry run on a scratch copy of this repo: the install worked and `next build` compiled, **but `tsc` failed** on the vendored file (`noUncheckedIndexedAccess`: `'r' is possibly 'undefined'` in `Aurora.tsx`).

## Decisions this forces (for the Phase 1 plan)

- Vendored React Bits files live in `src/features/cover-backgrounds/vendor/` (moved after install), start with `// @ts-nocheck`, and are ignored by ESLint and Prettier. They are third-party code; our own wrappers in `src/features/cover-backgrounds/components/` are fully strict-typed and tested.
- Backgrounds are client-only and loaded with `next/dynamic` (`ssr: false`); see section 9b of the design.
- License: "MIT + Commons Clause", with an explicit grant to use the software as part of an application, website or product.

## Name mapping (all 64 matched)

Every Figma name matched a React Bits item by title. Props that reproduce the Figma look are recorded per background in the feature spec during Phase 1.

| Figma `Cover BG / ...` | Install | npm dependencies |
|---|---|---|
| Acid Squares | `@react-bits/AcidSquares-TS-TW` | none |
| Aero Shards | `@react-bits/AeroShards-TS-TW` | `vgpu@^0.3.1` |
| Antigravity | `@react-bits/Antigravity-TS-TW` | none |
| Aurora | `@react-bits/Aurora-TS-TW` | none |
| Balatro | `@react-bits/Balatro-TS-TW` | none |
| Ballpit | `@react-bits/Ballpit-TS-TW` | none |
| Beams | `@react-bits/Beams-TS-TW` | none |
| CRT Warp | `@react-bits/CRTWarp-TS-TW` | none |
| Color Bends | `@react-bits/ColorBends-TS-TW` | `three@^0.180.0` |
| Dark Veil | `@react-bits/DarkVeil-TS-TW` | none |
| Dither | `@react-bits/Dither-TS-TW` | none |
| Dot Field | `@react-bits/DotField-TS-TW` | none |
| Dot Grid | `@react-bits/DotGrid-TS-TW` | none |
| Faulty Terminal | `@react-bits/FaultyTerminal-TS-TW` | none |
| Ferrofluid | `@react-bits/Ferrofluid-TS-TW` | none |
| Floating Lines | `@react-bits/FloatingLines-TS-TW` | none |
| Flux Lines | `@react-bits/FluxLines-TS-TW` | none |
| Galaxy | `@react-bits/Galaxy-TS-TW` | none |
| Ghost Fibers | `@react-bits/GhostFibers-TS-TW` | none |
| Gradient ASCII | `@react-bits/GradientASCII-TS-TW` | none |
| Gradient Blinds | `@react-bits/GradientBlinds-TS-TW` | none |
| Gradient Waves | `@react-bits/GradientWaves-TS-TW` | none |
| Grainient | `@react-bits/Grainient-TS-TW` | none |
| Grid Distortion | `@react-bits/GridDistortion-TS-TW` | none |
| Grid Motion | `@react-bits/GridMotion-TS-TW` | none |
| Grid Scan | `@react-bits/GridScan-TS-TW` | none |
| Holo Mosaic | `@react-bits/HoloMosaic-TS-TW` | none |
| Hyperspeed | `@react-bits/Hyperspeed-TS-TW` | `three@^0.180.0` |
| Iridescence | `@react-bits/Iridescence-TS-TW` | none |
| Letter Glitch | `@react-bits/LetterGlitch-TS-TW` | none |
| Light Pillar | `@react-bits/LightPillar-TS-TW` | none |
| Light Rays | `@react-bits/LightRays-TS-TW` | none |
| Light Tunnel | `@react-bits/LightTunnel-TS-TW` | none |
| Lightfall | `@react-bits/Lightfall-TS-TW` | none |
| Lightning | `@react-bits/Lightning-TS-TW` | none |
| Line Waves | `@react-bits/LineWaves-TS-TW` | none |
| Liquid Chrome | `@react-bits/LiquidChrome-TS-TW` | none |
| Liquid Ether | `@react-bits/LiquidEther-TS-TW` | none |
| Magic Rings | `@react-bits/MagicRings-TS-TW` | none |
| Magnet Lines | `@react-bits/MagnetLines-TS-TW` | none |
| Micro Slats | `@react-bits/MicroSlats-TS-TW` | `ogl@^1.0.11` |
| Molten Metal | `@react-bits/MoltenMetal-TS-TW` | none |
| Orb | `@react-bits/Orb-TS-TW` | none |
| Particles | `@react-bits/Particles-TS-TW` | none |
| Pattern Waves | `@react-bits/PatternWaves-TS-TW` | `ogl@^1.0.11` |
| Pixel Blast | `@react-bits/PixelBlast-TS-TW` | none |
| Pixel Snow | `@react-bits/PixelSnow-TS-TW` | none |
| Plasma | `@react-bits/Plasma-TS-TW` | none |
| Plasma Wave | `@react-bits/PlasmaWave-TS-TW` | none |
| Prism | `@react-bits/Prism-TS-TW` | none |
| Prismatic Burst | `@react-bits/PrismaticBurst-TS-TW` | none |
| Radar | `@react-bits/Radar-TS-TW` | none |
| Ripple Grid | `@react-bits/RippleGrid-TS-TW` | none |
| Scanner | `@react-bits/Scanner-TS-TW` | none |
| Shape Grid | `@react-bits/ShapeGrid-TS-TW` | none |
| Shape Waves | `@react-bits/ShapeWaves-TS-TW` | `vgpu@^0.3.1` |
| Side Rays | `@react-bits/SideRays-TS-TW` | none |
| Silk | `@react-bits/Silk-TS-TW` | none |
| Sliced Waves | `@react-bits/SlicedWaves-TS-TW` | none |
| Soft Aurora | `@react-bits/SoftAurora-TS-TW` | none |
| Threads | `@react-bits/Threads-TS-TW` | none |
| Topography | `@react-bits/Topography-TS-TW` | none |
| Waves | `@react-bits/Waves-TS-TW` | none |
| Web Threads | `@react-bits/WebThreads-TS-TW` | none |

## Dependencies across all 64

- `ogl@^1.0.11`: used by 2 backgrounds
- `three@^0.180.0`: used by 2 backgrounds
- `vgpu@^0.3.1`: used by 2 backgrounds

## Static thumbnails (2026-12-05)

The picker tiles, the Identity card preview and the poster of the live cover use static images, not live canvases (`PRO-036`). Each `Cover BG / <Name>` component above was exported from Figma with `get_screenshot` (the node renders at its natural 320×180, about 2x the 176px desktop tile), converted to WebP (quality 90) with `sharp`, and stored as `public/cover-backgrounds/<registry slug>.webp`. All 64 Figma names map to a registry slug; the 64 files total about 443 KB. To refresh one, export the node again and overwrite its file; `src/features/cover-backgrounds/__tests__/cover-thumbnails.test.tsx` checks that every slug has exactly one file.
