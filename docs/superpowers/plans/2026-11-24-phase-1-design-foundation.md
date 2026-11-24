# Phase 1: Design Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every token, text style and component of the Plinth Figma design system exists in code, matches Figma exactly in Light, Dark and all five accents, and is proven by strict style assertions plus Figma-baseline screenshots in a dev-only gallery.

**Architecture:** Tokens are CSS variables (Tailwind v4 theme) switched by a `dark` class and a `data-accent` attribute set on `<html>` on the server. Components live in `src/shared/ui/<name>/` (built on shadcn/Radix primitives where they fit). A dev gallery route renders every variant and state. Two test layers: strict (bounding boxes and computed styles against values read from Figma) and visual (screenshots against Figma-exported baselines).

**Tech Stack:** Tailwind v4, shadcn/ui (radix, `--pointer`), Radix primitives, `class-variance-authority` and `cn`, Hugeicons, `next/font`, Vitest (dom + axe), Playwright, local Figma desktop MCP.

**Spec:** `docs/features/design-system/spec.md` (cases `DSN-001..113`, status in progress, node list confirmed by the owner 2026-11-24). Tokens: `docs/figma-design/tokens.md` and `analysis.md`. Design: `docs/superpowers/specs/2026-11-24-plinth-platform-design.md` sections 9 and 10. Roadmap: `2026-11-24-plinth-master-plan.md`. Branch: `phase-1/design-foundation`.

Out of this plan (own specs and plans later in Phase 1): cover backgrounds `COV` (React Bits), rich-text editor `RTE`, `OG Image / Default` (`SEO`).

## Global Constraints

- UI equals Figma exactly. Where Figma is ambiguous or inconsistent, log it in `docs/figma-issues.md` and ask the owner; never guess. If a needed node is missing, ask for its link.
- Server component by default; a client component carries a one-line `// client: <reason>` comment (interactivity, Radix state, or browser API).
- No hardcoded colors, sizes, fonts or radii in components: only tokens and theme utilities. No user-visible copy beyond what the component needs for Figma parity; real content comes from the database in later phases.
- Fonts: Bricolage Grotesque, Manrope, Geist Mono via `next/font`; icons Hugeicons stroke-rounded, 1.5 px.
- `prefers-reduced-motion` disables transitions and animations globally.
- Features and shared code follow the boundary rules; `shared` imports nothing from `features`, `server` or `app`.
- Tests carry case ids as `[DSN-NNN]`. Do not deploy and do not commit unless the owner asks; work stays on `phase-1/design-foundation` (see `docs/git-workflow.md`). Run all checks locally.
- Visual comparison: strict layer has no tolerance beyond 0.5 px rounding; screenshot tolerance is calibrated once in Task 6 and only absorbs text anti-aliasing.

## Review Focus

1. First paint with a non-default theme/accent (cookie set): the server HTML must already carry `class="dark"` and `data-accent`, with no flash and no hydration mismatch.
2. Keyboard focus ring on every focusable component in Dark and every accent: visible, matches `Focus/ring` (3 px, accent at the Figma alpha), at least 3:1 against its background.
3. Long, empty or missing text in components with text (Figma node `58:303` "Edge cases"): truncation or wrapping follows Figma; nothing overflows its container.
4. Overlay components (Dialog, Dropdown, Bottom Sheet, Tooltip): Escape closes, focus returns to the trigger, focus is trapped while open, scroll lock works.
5. The dev gallery route returns 404 in a production build and is absent from the production route manifest.

## Shared procedure for every component task (P)

Each component task follows P. Case ids come from the task; node ids from `docs/figma-design/nodes/03-components.md`.

- [ ] **P1 Read Figma.** For each variant node run `pnpm figma:node <nodeId>` (Task 6) which saves the local MCP `get_design_context` result and a screenshot to the scratch area, and print the values needed. Record the exact expected values (width, height, padding, gap, border, radius, shadow, font style, colors as token names) in `src/shared/ui/<name>/<name>.figma.ts` as `export const figma: ComponentFigma` (type from Task 6). This file is the strict-layer source of truth; do not copy numbers from memory.
- [ ] **P2 Write failing tests.** `src/shared/ui/<name>/<name>.test.tsx` (Vitest dom): renders every variant/state prop, keyboard behavior, accessible name/role, `expect(await axe(container)).toHaveNoViolations()`. `e2e/design-system/<name>.spec.ts` (Playwright, project `desktop-1440`, route `/dev/components#<name>`): for each variant and each theme (Light, Dark, and one non-green accent) call `expectMatchesFigma(locator, figma.<variant>, theme)`; for Light/default accent also `toHaveScreenshot("<name>-<variant>.png")`. Tests are named `[DSN-NNN] ...` for the case ids listed in the task.
- [ ] **P3 Run and watch them fail** (`pnpm test <path>`, `pnpm e2e e2e/design-system/<name>.spec.ts`); the e2e baselines come from `pnpm figma:baselines <name>` (Task 6) before this run.
- [ ] **P4 Implement** the component and its gallery entry (`src/app/(dev)/dev/components/entries/<name>.tsx`) from tokens and primitives; export from `src/shared/ui/<name>/index.ts`.
- [ ] **P5 Run unit, e2e, `pnpm lint`, `pnpm typecheck`;** all green with output read. Fix the component, never the expected values, unless Figma was misread (then re-read the node).

---

## Task 1: Complete token set (DSN-001, DSN-002, DSN-003)

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/tokens.test.ts`, `docs/figma-design/tokens-extra.md`
- Modify: `src/app/globals.css` (import tokens, keep shadcn base layer), `docs/figma-design/tokens.md` (merge extra tokens)

**Interfaces:**
- Produces: CSS variables `--background`, `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--foreground-secondary`, `--border`, `--border-strong`, `--input`, `--primary`, `--primary-foreground`, `--secondary`, `--surface-subtle`, `--app-background`, `--ring`, `--brand`, `--brand-foreground`, `--brand-subtle`, `--brand-muted`, `--brand-border`, `--success*`, `--warning*`, `--destructive*`, `--overlay`, `--chart-heat-0..4` plus `--accent-50..950`, with values from `tokens.md` for `:root` (Light) and `.dark`; accent ramps under `[data-accent="green|blue|violet|orange|rose"]`; Tailwind theme colors mapped to them (`bg-background`, `text-brand`, ...).

- [ ] **Step 1: Extract the missing Dark values** (overlay, success-strong, warning-border, destructive-muted, destructive-strong, chart/heat-0..4, brand-subtle, and any token used by components but absent from the Themes frame). Use the local MCP `get_variable_defs` on the nodes that use them (swatches in `Foundations · Color` `117:672` set to Dark mode if present, otherwise nodes in the Dark screens `2062:46856` and `2062:50880`); write results to `docs/figma-design/tokens-extra.md`. If a Dark value cannot be found, ask the owner; do not derive it.
- [ ] **Step 2: Write the failing test** `src/styles/tokens.test.ts` reading `docs/figma-design/tokens.json` and `tokens.css`: `[DSN-001]` every semantic token in the json has a Light value in `:root` and a Dark value in `.dark` equal to the json; `[DSN-002]` for each ramp, `[data-accent="<name>"]` defines `--accent-50..950` equal to the json, and `--brand`/`--ring` resolve to the ramp's 500/600 per Figma; `[DSN-003]` every token listed in `tokens-extra.md` is present with both values.
- [ ] **Step 3: Run, expect FAIL** (`pnpm test src/styles`).
- [ ] **Step 4: Implement `tokens.css`** (a small generator script `scripts/figma/build-tokens-css.mjs` is allowed so the CSS is derived, not hand-typed; the test then guards the output). Map shadcn variable names (`--primary`, `--ring`, ...) onto Plinth tokens so shadcn primitives pick them up.
- [ ] **Step 5: Run, expect PASS;** `pnpm build` passes.

## Task 2: Fonts and text styles (DSN-004, DSN-005)

**Files:**
- Create: `src/styles/typography.css`, `src/shared/lib/fonts.ts`, `src/styles/typography.test.ts`, `e2e/design-system/typography.spec.ts`
- Modify: `src/app/layout.tsx` (fonts on `<html>`, remove the Geist preset font)

**Interfaces:**
- Produces: `fonts` (`bricolage`, `manrope`, `geistMono` from `next/font/google` with CSS variables `--font-display`, `--font-sans`, `--font-mono`); one utility class per Figma text style named like the style (`text-display-404-desktop`, `text-heading-h1`, `text-body-default`, `text-label-nav`, `text-mono-eyebrow`, ...), 40+ in total, each setting size, line-height, weight, letter-spacing and `font-variation-settings: "opsz" 14, "wdth" 100` for Bricolage.

- [ ] **Step 1: Write failing tests.** `[DSN-005]` Vitest parses `typography.css` and asserts every style from `analysis.md` "Typography" has exact size, line-height, weight, letter-spacing (the table in `analysis.md` is the source; the test embeds the expected table). `[DSN-004]` Playwright: on the gallery typography section each style's computed `font-family`, `font-size`, `line-height`, `font-weight`, `letter-spacing` equals Figma, and `document.fonts.check` is true for the three families; CLS from font loading is 0 (`next/font` adjust fallback).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** fonts and CSS utilities; set `lang`, font variables and `antialiased` on `<html>`.
- [ ] **Step 4: Run, expect PASS.**

## Task 3: Spacing, radius and elevation (DSN-006)

**Files:**
- Create: `src/styles/scales.css`, `src/styles/scales.test.ts`
- Modify: `src/app/globals.css`

**Interfaces:**
- Produces: theme spacing `space-0-5..20` (2 px to 80 px per `analysis.md`), radius `xs 4, sm 6, md 8, lg 10, xl 14, 2xl 16, 3xl 28, full`, shadows `shadow-xs/sm/md/lg/sheet/top`, and `ring-focus` / `ring-focus-error` utilities (3 px spread at `rgba(34,197,94,0.3)` / `rgba(220,38,38,0.2)`; the accent version follows `--brand` at 0.3 alpha).

- [ ] **Steps:** write `[DSN-006]` tests asserting each scale value and each shadow string equals the `analysis.md` values; run RED; implement; run GREEN. Resolve in `docs/figma-issues.md` whether `Focus/ring` alpha follows the accent or stays green (Figma shows green only): ask the owner before Task 4 uses it.

## Task 4: Server-side theme and reduced motion (DSN-007)

**Files:**
- Create: `src/shared/lib/theme.ts`, `src/shared/ui/theme-switcher.tsx` (dev only use for now), `src/shared/lib/theme.test.ts`, `e2e/design-system/theme.spec.ts`
- Modify: `src/app/layout.tsx`, `src/styles/tokens.css` (reduced-motion rule)

**Interfaces:**
- Produces: `type Theme = { mode: "light" | "dark"; accent: "green" | "blue" | "violet" | "orange" | "rose" }`; `defaultTheme: Theme` (`light`, `green`); `parseTheme(raw: { mode?: string; accent?: string }): Theme` (unknown values fall back to defaults); `themeAttributes(theme: Theme): { className: string; "data-accent": string }`; cookie names `plinth-mode`, `plinth-accent` (dev/visitor override); later phases read the owner's saved theme from the database instead (Phase 2).
- Layout reads the theme in the server layout and sets `<html class data-accent>`.

- [ ] **Step 1: Failing tests.** `[DSN-007]` unit tests for `parseTheme` (unknown mode, unknown accent, missing values, injection attempts like `"dark\" onload=..."` fall back to defaults) and `themeAttributes`; Playwright: with cookies `plinth-mode=dark; plinth-accent=violet` the **server HTML** (fetched with `request`, JS disabled) already contains `class="dark"` and `data-accent="violet"`; after switching in the gallery without reload the computed `--brand` changes; with `prefers-reduced-motion: reduce` computed `transition-duration` of gallery components is `0s`.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement** (layout reads cookies via `cookies()`; remember cacheComponents: read dynamic data inside a Suspense boundary or mark the layout dynamic per Next 16 rules, confirm with the Next.js DevTools MCP docs). **Step 4: Run, expect PASS.**

## Task 5: Icon wrapper (DSN-008, DSN-011)

**Files:**
- Create: `src/shared/ui/icon/icon.tsx`, `src/shared/ui/icon/icons.ts`, `src/shared/ui/icon/icon.test.tsx`, `e2e/design-system/icon.spec.ts`

**Interfaces:**
- Produces: `type IconName = "mail-01" | "file-01" | ... ` (the 41 names in node `64:919`); `Icon({ name, size?: 16 | 20 | 24, className }): JSX.Element` rendering the Hugeicons stroke-rounded glyph at stroke width 1.5, `aria-hidden` unless `label` is given.

- [ ] **Steps:** failing tests `[DSN-011]` all 41 names resolve and render an `svg` with stroke width 1.5, unknown name is a type error (`// @ts-expect-error` test), `label` sets `role="img"` and `aria-label`, default is `aria-hidden`; Playwright size matches Figma (24 px) and stroke color uses `currentColor`; `[DSN-008]` the wrapper is the only import site of the icon package (lint rule `no-restricted-imports` on `@hugeicons/*` outside `src/shared/ui/icon`). RED, implement with `@hugeicons/react` + `@hugeicons/core-free-icons` (look names up with the Hugeicons MCP, do not guess export names), GREEN.

## Task 6: Dev gallery, Figma baseline pipeline and calibration (DSN-009, DSN-010)

**Files:**
- Create: `src/app/(dev)/dev/components/page.tsx`, `src/app/(dev)/dev/components/layout.tsx`, `src/app/(dev)/dev/components/entries/index.ts`, `src/server/is-production.ts`, `e2e/support/figma-expect.ts`, `e2e/support/theme.ts`, `scripts/figma/node-tool.mjs`, `scripts/figma/export-baselines.mjs`, `e2e/figma-baseline/manifest.json`, `e2e/design-system/gallery.spec.ts`, `docs/testing.md` (calibration section)
- Modify: `src/server/env.ts` (export `isProduction`), `package.json` (`figma:node`, `figma:baselines`), `.github/workflows/ci.yml` not needed

**Interfaces:**
- Produces:
  - `isProduction: boolean` from `src/server/env.ts` (reads `NODE_ENV`; the only allowed place).
  - Gallery: `/dev/components` renders each registered entry in a section `id="<name>"`; the route calls `notFound()` when `isProduction`. `registerEntry(name: string, node: ReactNode)` pattern via the `entries` index.
  - `type ComponentFigma = Record<string, { width?: number; height?: number; padding?: [number, number, number, number]; gap?: number; radius?: number; border?: { width: number; color: TokenName }; background?: TokenName | "transparent"; color?: TokenName; font?: TextStyleName; shadow?: ShadowName; opacity?: number }>` (keys are variant names) and `TokenName`, `TextStyleName`, `ShadowName` unions generated from tokens.
  - `expectMatchesFigma(locator: Locator, expected: ComponentFigma[string], theme: { mode: "light" | "dark"; accent: string }): Promise<void>` sets the theme through cookies, then asserts bounding box (±0.5 px) and computed styles; colors compare against the token's value for that theme.
  - `pnpm figma:node <nodeId>` prints a compact summary from `get_design_context` and saves it under the scratch directory; `pnpm figma:baselines [name...]` reads `manifest.json` (`{ name, nodeId, project }[]`) and writes Figma screenshots (via local MCP `get_screenshot`) to `e2e/figma-baseline/<project>/<name>.png`.

- [ ] **Step 1: Failing tests.** `[DSN-009]` Playwright: `/dev/components` returns 200 in the dev server with a section per registered entry; a unit test on the route module asserts `notFound` is called when `isProduction` is true; a build-output test greps the production route manifest (`.next` metadata read by a script, not by the agent) for `/dev/components` absent. `figma-expect` helper tests with a fixture page: a wrong width fails, a right one passes, a Dark token mismatch fails.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement** gallery, helper, scripts. The gallery must not be tree-shaken into production bundles (entries imported only from the dev route).
- [ ] **Step 4: Baseline and calibration `[DSN-010]`.** Export baselines for `Button` and `Input` nodes, implement nothing new, and measure `maxDiffPixelRatio` of the Task 7-style Button vs its baseline (after Task 8) or a temporary hand-built Button now. Set the global `toHaveScreenshot` `maxDiffPixelRatio` to the largest measured value for text-only differences, rounded up to the next 0.1%; prove the tolerance is tight by a test that changes a color token by one step and fails. Record the number, method and date in `docs/testing.md`.
- [ ] **Step 5: Run, expect PASS;** `pnpm build` and a check that the production build 404s the gallery (`pnpm build && pnpm start`, curl `/dev/components` returns 404).

## Task 7: Navigation and layout components (DSN-012..023)

Components: Nav Link `39:235` (DSN-012..014), Text Link `64:1542` (015..017), Section Header `55:275` (018..020), Divider / Hatch `55:286` (021..023).
**Files:** `src/shared/ui/{nav-link,text-link,section-header,divider-hatch}/`, e2e specs, gallery entries.
**Interfaces:**
- `NavLink({ href: string; active?: boolean; children: ReactNode }): JSX.Element` (client only if it needs pathname; prefer an `active` prop from the caller), `TextLink({ href: string; external?: boolean; children })`, `SectionHeader({ eyebrow: string; title: string; description?: string })`, `DividerHatch(): JSX.Element` (pattern from Figma, decorative, `aria-hidden`).
- Follow procedure P for each component; states Default/Active/Hover/Focus map to props, `:hover`, `:focus-visible`.

## Task 8: Actions: Button, Icon Button, Toast / Copied (DSN-024..032)

Button `59:441` (variants Primary, Outline, Ghost, Destructive × Default/Hover/Focus/Pressed/Disabled), Icon Button `59:458` (Large 44, Medium 40, Small 32), Toast / Copied `59:459`.
**Interfaces:** `Button` wraps shadcn button: `variant: "primary" | "outline" | "ghost" | "destructive"`, `size?` per Figma, `asChild`, `loading?` only if Figma has it (it does not: do not add). `IconButton({ icon: IconName; label: string; size: "lg" | "md" | "sm"; variant? })` requires `label` (accessible name). `Toast` base visual component without timer logic.
Follow procedure P. Pressed state is `:active`; Focus is `:focus-visible` with the ring from Task 3. Disabled uses `disabled` and is not focusable.

## Task 9: Content cards (DSN-033..041)

Experience Card `20:32` (Open/Closed, accordion), Project Card `32:115` (Default/Hover/Dimmed), Blog Post Row `60:377` (Default/Hover). Edge cases node `58:303` governs truncation.
**Interfaces:** `ExperienceCard({ company, role, period, summary, open, onOpenChange, children? })` (client: accordion state), `ProjectCard({ title, description, tags: string[], image?: ImageSource, dimmed?: boolean })`, `BlogPostRow({ title, date, readTime, href })`. Images use the project's image component with explicit sizes; no remote assets from Figma URLs (download assets, see `figma-design-to-code` skill rules).

## Task 10: Forms part 1: Input, Textarea, Search Field, Chip (DSN-042..050, DSN-060..062)

Input `87:717` (Default, Focus, Error, Error focus, Disabled), Textarea `87:718`, Search Field `115:760`, Chip `87:725`.
**Interfaces:** `Input({ label: string; error?: string; ...InputHTMLAttributes })` with an associated label, `aria-invalid` and `aria-describedby` for the error; `Textarea` likewise; `SearchField({ value, onChange, placeholder })` (`role="search"`); `Chip({ children, onRemove? })`. Mono input font follows `Mono/Input` (desktop) and `Mono/Input Mobile` (mobile) breakpoints.

## Task 11: Forms part 2: Switch, Checkbox, Radio, Segmented Control (DSN-051..059, DSN-063..065)

Switch `74:653`, Checkbox `115:752` (Unchecked, Checked, Indeterminate, Disabled), Radio `115:759`, Segmented Control `115:788` (Active=1..3).
**Interfaces:** Radix-based: `Switch({ checked, onCheckedChange, label })`, `Checkbox({ checked: boolean | "indeterminate", onCheckedChange, label, disabled? })`, `RadioGroup`/`Radio`, `SegmentedControl({ options: { value: string; label: string }[]; value; onValueChange })` (arrow keys move, `role="radiogroup"` semantics). Field borders use `--input` (3.4:1, WCAG 1.4.11).

## Task 12: Overlays and feedback (DSN-066..089)

Toast `87:872` (Success/Error/Info), Dialog `87:873`, Empty State `87:904`, Skeleton Row `87:921`, Menu Item `116:759`, Dropdown Menu `116:762`, Tooltip `116:805`, Bottom Sheet `116:809`.
**Interfaces:** `Toast({ type: "success" | "error" | "info"; title: string; description?: string })` (visual) plus a `toast()` function and `<Toaster />` using the shadcn toast primitive styled to Figma; `Dialog` (Radix), `DropdownMenu` with `MenuItem({ destructive? })`, `Tooltip`, `BottomSheet` (side sheet on right for mobile menu uses the same primitive: `Sheet({ side: "right" | "bottom" })`), `EmptyState({ icon, title, description, action? })`, `SkeletonRow()` (respects reduced motion).
Review Focus 4 applies: add tests for Escape, focus return and trap per overlay (`[DSN-069..071]`, `[DSN-081..083]`, `[DSN-087..089]`).

## Task 13: Data display (DSN-090..104)

Badge / Status `74:679` (Published, Draft, Hidden, New), Stat Card `85:689`, Tab `85:688`, Badge / Count `115:793` (Brand, Neutral), Avatar `115:848` (Image/Initials × 24, 32, 40, 48).
**Interfaces:** `StatusBadge({ status: "published" | "draft" | "hidden" | "new" })`, `StatCard({ label, value, delta? })` (only if Figma shows delta: check node), `Tab({ active?, children })` inside a tablist wrapper `Tabs`, `CountBadge({ tone: "brand" | "neutral"; count: number })`, `Avatar({ src?: ImageSource; name: string; size: 24 | 32 | 40 | 48 })` (initials from `name`, `Display/Initials L/M/S` styles by size).

## Task 14: Sticky navigation (DSN-105..113)

Sticky Navbar / Desktop `150:488` (Active = Experience, Projects, GitHub, Stack, Education, Blog), Sticky Navbar / Mobile `150:536` (Closed `150:534`, Open `158:432`), Back to Top `150:549`; behavior frames in `08 · States & flows` section `124:340` and the mobile `Overlay / Menu sheet` `2025:1981`.
**Interfaces:** `StickyNavbar({ sections: { id: string; label: string }[]; activeId: string })` (desktop with section tabs and scroll progress), `MobileNavbar({ sections, open, onOpenChange })` using `Sheet({ side: "right" })`, `BackToTop()` (appears after scroll threshold from Figma). Scroll-spy and progress logic live in a hook `useScrollSpy(ids: string[]): { activeId: string; progress: number }` (client); Lenis arrives in Phase 3 with the site pages, this task uses native scroll.
Tests add: keyboard access to sheet items, `aria-current` on the active tab, progress bar value matches scroll position, reduced motion disables smooth scroll.

## Task 15: Phase gate

- [ ] **Step 1:** every `DSN-` case has a passing test: set `**Status: done**` in `docs/features/design-system/spec.md`, run `pnpm check:spec-coverage` and `pnpm verify`; expect all green.
- [ ] **Step 2:** `pnpm e2e` green at all four projects for gallery smoke; strict and visual specs run under `desktop-1440` (components are viewport-independent); document in `docs/testing.md`.
- [ ] **Step 3:** axe clean on the whole gallery in Light and Dark and one non-green accent.
- [ ] **Step 4:** `docs/figma-issues.md` has no open item without an owner decision.
- [ ] **Step 5:** final whole-branch review by a fresh reviewer (most capable model) with this plan's Review Focus; fix Critical and Important findings test-first.
- [ ] **Step 6:** report to the owner; merging to `main` and the single phase-end Vercel preview only when the owner asks.

---

## Self-review (spec coverage)

- DSN-001..003 Task 1; 004, 005 Task 2; 006 Task 3; 007 Task 4; 008, 011 Task 5; 009, 010 Task 6; 012..023 Task 7; 024..032 Task 8; 033..041 Task 9; 042..050 and 060..062 Task 10; 051..059 and 063..065 Task 11; 066..089 Task 12; 090..104 Task 13; 105..113 Task 14. All 113 cases are owned.
- Names kept consistent: `Theme`, `parseTheme`, `themeAttributes`, `ComponentFigma`, `expectMatchesFigma`, `IconName`, `Sheet`, `useScrollSpy`.
- Known risks recorded: Focus ring accent behavior (Task 3 owner question), Dark values missing for extra tokens (Task 1 step 1), Next 16 cacheComponents and cookies in layout (Task 4), screenshot tolerance calibration (Task 6).
