# Plinth Master Plan (roadmap, workflow and gates)

> **For agentic workers:** This is the roadmap, not a task list. Each phase and each feature slice gets its own detailed plan, written just before it starts (see "Why plans are written phase by phase"). REQUIRED SUB-SKILL for executing any detailed plan: superpowers:subagent-driven-development (recommended) or superpowers:executing-plans.

**Goal:** Deliver Plinth (portfolio site plus CMS admin, pixel-perfect to the Figma file) in vertical phases, each ending in working, tested, deployable software.

**Architecture:** One Next.js app, Hono for `/api`, Neon Postgres + Drizzle, Cloudflare R2 for images (configured in the admin), Better Auth with TOTP, feature-based folders, server-first rendering with cache tags.

**Tech Stack:** Next.js (latest, currently 16.x), React 19, TypeScript strict, Hono, Better Auth, nuqs, Zustand, Tiptap, Lenis, Motion, shadcn/ui (`--pointer`), Tailwind v4, Drizzle, Vitest, Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-11-24-plinth-platform-design.md` (approved 2026-11-24). Figma reference: `docs/figma-design/analysis.md` and `docs/figma-design/nodes/`.

## Global Constraints

- Package manager is pnpm only. Only these four deployment env vars exist: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL`. Any other config is stored in the database and edited in the admin.
- Pages use Next.js App Router file routing; every `/api/*` route is Hono. No separate backend.
- Server component by default; a client component needs a one-line reason comment.
- No user-visible content or setting is hardcoded; "Alex Rivera" exists only in seed data.
- Features import each other only through `index.ts`; `shared` never imports `features`.
- UI must equal Figma at 1920, 1440, 768, 390 (admin 1440 and 390), Light and Dark, five accents, all states. If a needed node is missing, stop and ask the owner for the node link.
- Docs are English. Agent access to `.next/**`, `node_modules/**` and build/test output is denied.
- No email service. TOTP only for 2-step. Rich text is Tiptap JSON through one shared editor and one shared renderer. Cover backgrounds are the real React Bits components.
- A task is done only when its tests pass and its feature spec's case ids all have tests.

## Review Focus

Cross-phase inputs most likely to bite and that no single feature's happy path covers; each is pinned by a test in the task that owns the code.

1. An admin save that succeeds in the database but fails to revalidate the cache tag (public page stays stale). Expected: the API reports success only after the tag is revalidated, and a test reads the public page after a save.
2. Rich text containing `<script>`, `javascript:` links, or unknown node types pasted into the editor. Expected: stripped on save and on render.
3. Two admin tabs editing the same record. Expected: the later save is rejected with a clear conflict message (version check), not a silent overwrite.
4. A slug collision or a slug change on content with existing public URLs. Expected: unique slugs enforced, and old slugs redirect to the new one.
5. Storage not configured, or R2 credentials wrong, while an editor tries to upload. Expected: a clear admin message, no crash, nothing half-saved.

## Why plans are written phase by phase

Later plans depend on facts that do not exist yet (exact package behavior, the real component API, the owner's confirmation of Figma nodes for a module). Writing every feature plan now would mean guessing and rewriting them. The rule is therefore: **no phase starts without its spec and its plan, and no feature slice starts without the owner's node confirmation.**

## Per-feature workflow (applies to every slice)

1. **Spec** `docs/features/<feature>/spec.md`: purpose, user-visible behavior, data model, API, Figma nodes used, and numbered cases `CODE-001...` covering happy path, validation, empty/loading/error, permissions, responsive sizes, Light/Dark and accents, SEO, accessibility, keyboard, cache revalidation.
2. **Owner gate:** list the Figma node ids the slice will use (taken from `docs/figma-design/nodes/`) and ask the owner to confirm or add node links. Nothing is built before this.
3. **Plan** `docs/features/<feature>/plan.md` using superpowers:writing-plans.
4. **Execute** test-first. Test names carry the case id in the form `[EXP-001] description`.
5. **Definition of Done:** all case ids have a passing test (`pnpm check:spec-coverage`), `pnpm verify` is green, visual tests pass at every size and theme for the slice, axe has no violations, metadata and OG are asserted, docs updated. The slice is checked locally (Chrome DevTools MCP against the local build); it is deployed to a Vercel preview only at the end of the phase, not per slice (see `docs/git-workflow.md`).

Feature codes: DSN design system, NAV sticky navigation, RTE rich-text editor, MED media/R2, COV cover backgrounds, AUTH, SET site settings and theme, SEO, SEC sections and layout, ADM admin shell, PRO profile and hero, EXP experience, PRJ projects, EDU education, TEC tech stack, BLG blog, MSG messages and contact, GH GitHub heatmap, HOM home, ABT about, CON contact page, LEG privacy and terms, E404 not found.

## Visual testing approach (refinement of the spec)

A raw pixel diff against a Figma PNG will not reach zero because browser and Figma render text differently. Two layers are used:

- **Strict layer:** assertions on geometry and computed styles (bounding boxes, font family/size/weight/line-height, colors, spacing, radius, shadows) against values read from Figma. No tolerance beyond sub-pixel rounding.
- **Visual layer:** Playwright screenshots compared with the committed Figma baselines in `e2e/figma-baseline/`. The tolerance is calibrated once in Phase 1 and recorded in `docs/testing.md`; it only absorbs text anti-aliasing, never layout or color differences.

## Phases

| Phase | Deliverable | Exit criteria | Detailed plan |
|---|---|---|---|
| 0 Tooling and scaffold | Repo, agent setup, Next.js + pnpm, shadcn `--pointer`, test and DB infra, Hono health route, Vercel preview | `pnpm verify` green on a clean clone; preview deploy serves `/api/health` | `2026-11-24-phase-0-tooling-and-scaffold.md` (written) |
| 1 Design foundation | All tokens (Light, Dark, 5 accents), fonts, every Figma component with variants and states, dev gallery, visual calibration, Tiptap editor component, React Bits install notes | Every component in `docs/figma-design/nodes/03-components.md` implemented and visually tested | to write |
| 2 Platform core | DB base schema and seed, Hono middleware (auth, rate limit, errors, request id), Better Auth + TOTP, site settings, theme without flash, SEO infra, cache/revalidate helpers, R2 storage driver | Owner can sign in with TOTP locally; theme and settings round-trip | to write |
| 3 Admin shell | Sign in, TOTP, shell, overview, settings (including Storage and SEO), sections and layout, mobile admin bars | Admin screens at 1440 and 390 match Figma | to write |
| 4 to 12 Feature slices | PRO, EXP (with gallery and lightbox), PRJ, EDU, TEC, BLG, MSG + CON, HOM + GH + COV, ABT, LEG, E404 (order refined after Phase 3) | Each slice meets its Definition of Done at all sizes and themes | per slice |
| Final | States and flows pass, accessibility, performance, SEO, security audits, deployment hardening | Audits clean, budgets met | to write |

## Owner actions and when they are needed

| When | Action |
|---|---|
| Phase 0 | Confirm Vercel and Neon accounts are usable by the CLI/MCP (they are connected already) |
| Phase 3 (Storage settings) | Create a Cloudflare R2 bucket and API token; enter them in Admin, Settings, Storage |
| Slice with GitHub heatmap | Provide GitHub username and a read-only token, entered in the admin |
| Every slice | Confirm Figma node list before the slice starts |
