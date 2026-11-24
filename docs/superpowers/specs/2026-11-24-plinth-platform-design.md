# Plinth Platform — Design

Date: 2026-11-24
Status: approved by the owner (2026-11-24)
Source of truth for UI: Figma file `bzm1eqfWbHOL4v1d5t1ezK` ("Plinth"). Extracted notes: `docs/figma-design/analysis.md`.

## 1. Intent and why

Build **Plinth** as a real, working product: a developer portfolio website plus its own CMS admin panel, implemented **pixel-perfect** from the Plinth Figma kit (48 site screens, 34 admin screens, 4 breakpoints, Light/Dark, 5 accents).

- Purpose: the owner's own portfolio.
- The owner edits everything through the admin panel, with no redeploy. Nothing is hardcoded because the owner wants full control from the admin.

Nothing on the public site is static. Name, bio, hero, sections and their order, projects, experience, education, tech stack, blog, galleries, contact info, SEO fields, theme mode, accent color, cover background: all come from the database and are editable in the admin. "Alex Rivera" exists only as seed data.

## 2. Goals

1. One Next.js (latest) + TypeScript app. No separate backend. Deployable to Vercel as is.
2. All API logic in **Hono**, mounted inside Next route handlers.
3. Public pages are SSR/server-rendered and cached; client components only where interaction needs them.
4. UI matches Figma exactly at 1920, 1440, 768 and 390 (admin: 1440 and 390), Light and Dark, all five accents.
5. SEO-friendly: metadata, Open Graph and Twitter tags, generated OG images, sitemap, robots, JSON-LD, canonical URLs, all editable per page from the admin.
6. Secure and fast: Better Auth, rate limiting, input validation, optimized queries and images, cache invalidation on admin saves.
7. Deep, traceable testing: no feature case is missed.
8. Documentation (English) and agent tooling (`.mcp.json`, skills, access rules) set up so future agent sessions are cheap and accurate.

## 3. Non-goals

- A separate backend service, GraphQL, or a second framework for pages.
- Pixel changes "for improvement". The design is not ours to reinterpret.
- Visual theme builder beyond what Figma shows (5 accents, Light/Dark, 64 cover backgrounds, 40 patterns are in Figma; user-defined brand ramps are out of scope for now).

## 4. Anti-goals (a failure even if it technically works)

- Any user-visible content or setting hardcoded in code instead of coming from the database.
- Any visual deviation from Figma, even small.
- Public pages that fetch their data in the browser, or flash the wrong theme on load.
- An admin that needs a redeploy to change content.
- A test suite that passes while a spec'd case has no test.

## 5. Requirements (from the owner) mapped to sections

| # | Requirement | Where |
|---|---|---|
| 1 | Next.js latest, TypeScript | 6 |
| 2 | Hono for API routing, one Next app, Vercel-deployable | 6, 7 |
| 3 | shadcn/ui with `--pointer` | 6, 9 |
| 4 | Better Auth | 8 |
| 5 | nuqs | 6, 10 |
| 6 | Zustand | 6, 10 |
| 7 | (number missing in the owner's list; ask the owner, see section 16) | 16 |
| 8 | SEO: OG image, OG title, etc. | 12 |
| 9 | Feature-based architecture | 7 |
| 10 | Rate limit, API optimization | 8, 13 |
| 11 | Pixel-perfect UI via Figma MCP at 1920/1440/768/390 | 9 |
| 12 | SSR first, CSR minimal, hybrid where needed | 10 |
| 13 | Lenis and Motion | 10 |
| 14 | Root `.mcp.json` (Next.js, shadcn, Chrome DevTools MCP) | 14 |
| 15 | `.claude` references docs and superpowers folders | 14 |
| 16 | GitHub, shadcn and other needed skills installed under `.claude` | 14 |
| 17 | Agent must not read `.next` and `node_modules` | 14 |
| 18 | All docs English, feature-wise plans and specs | 15 |
| 19 | Proper testing, vertical phases, no missed case | 11 |
| 20 | Follow each stack's best practices | 6 to 13 |
| 21 | Design system and components ready first, exact from Figma, Opus 5.5 for extraction when useful | 9 |

## 6. Approaches considered and the decision

How content is delivered:

- **A. Database-driven SSR with tag-based caching and revalidation (chosen by the owner).** Server components read from Postgres through a data layer; results are cached with cache tags; admin saves call Hono, which writes to the DB and revalidates the affected tags. Fast, cheap on Vercel, changes appear immediately.
- B. Fully dynamic SSR on every request. Simpler but slower and costlier. Rejected.
- C. File or Git-based content. Vercel's filesystem is read-only, so an admin cannot edit it. Rejected.

### Stack (owner's choices unless marked "my call")

| Area | Choice |
|---|---|
| Framework | Next.js latest, App Router, React latest, TypeScript strict |
| API | Hono, mounted at `src/app/api/[[...route]]/route.ts` via `hono/vercel`; typed client with Hono RPC (`hc`); Zod validation |
| Pages routing | Next App Router file-based routing stays for **pages** (needed for SSR, metadata, OG). Hono owns every `/api/*` route. (my call, confirmed by being unobjected; see section 16) |
| UI | shadcn/ui initialized with `--pointer`, Tailwind CSS (v4 unless shadcn requires otherwise), Hugeicons (stroke-rounded) |
| Auth | Better Auth, Drizzle adapter, email + password plus **TOTP** (authenticator app) via its two-factor plugin, with backup codes; single owner account, public sign-up disabled. No email service is used anywhere |
| URL state | nuqs |
| Client state | Zustand, only for UI state that must outlive a component (see 10) |
| Motion | Lenis (smooth scroll), Motion (animations), respecting `prefers-reduced-motion` |
| Cover backgrounds | **React Bits** components used directly (https://reactbits.dev/c/backgrounds), not rebuilt from Figma. See section 9b |
| Rich text | Tiptap (one shared editor component and one shared server renderer, see 17b) |
| Database (my call) | Neon Postgres + Drizzle ORM + drizzle-kit migrations. Driver: `pg` (node-postgres) with `attachDatabasePool` on Vercel, pooled URL for the app and direct URL for migrations (Neon's guidance) |
| File storage | **Cloudflare R2** (S3-compatible). Credentials and bucket settings are entered and managed in the admin, not in env. Uploads go browser → R2 through presigned URLs; the server then creates WebP variants with `sharp` and writes them back to R2. See section 8b |
| Rate limit store (my call) | Postgres table with atomic upsert counters (fixed/sliding window) in Hono middleware, plus a per-instance in-memory fast path for coarse limits. No Redis. See section 8b |
| Email | None. The contact form only writes to the admin inbox |
| Package manager | **pnpm** (owner's choice). `packageManager` field pinned in `package.json` (Corepack), `pnpm-lock.yaml` committed, `engines` set, npm/yarn lockfiles blocked with a preinstall check. Vercel installs with pnpm automatically |
| Lint/format (my call) | ESLint (Next config) + Prettier, TypeScript strict, `noUncheckedIndexedAccess` |
| Fonts | Bricolage Grotesque, Manrope, Geist Mono via `next/font` |

## 7. Architecture

Feature-based. `src/app` contains only routing glue (pages, layouts, route handlers, metadata exports) that composes features. Everything real lives in features.

```
src/
  app/                      # routing glue only
    (site)/...              # public pages (server components)
    (admin)/admin/...       # admin pages
    api/[[...route]]/route.ts   # mounts the Hono app
    sitemap.ts, robots.ts, opengraph-image routes
  features/
    <feature>/              # profile, experience, projects, education, tech-stack,
                            # blog, messages, site-settings, theme, auth, seo, home ...
      components/           # UI for this feature (server + client)
      server/               # queries (cached reads), services, revalidation
      api/                  # Hono sub-app for this feature
      schemas/              # Zod schemas shared by API, forms and tests
      store/                # Zustand stores (only if needed)
      hooks/
      __tests__/ or *.test.ts(x)
      index.ts              # public surface; other features import only from here
  server/
    app.ts                  # composes feature Hono apps, global middleware
    db/ (schema, client, migrations, seed)
    middleware/ (rate-limit, auth, error handling, request id)
  shared/
    ui/                     # shadcn components + Plinth components built from Figma
    lib/ hooks/ config/
  styles/                   # tokens (CSS variables), globals
e2e/                        # Playwright
docs/                       # all documentation (English)
```

Rules: features do not import each other's internals (only `index.ts`); `shared` never imports from `features`; `app` imports from features, never the reverse. Enforced with ESLint boundaries.

Data flow:

- **Read (public):** server component → feature `server/` query → Drizzle → cached with tags (e.g. `projects`, `project:<slug>`, `site-settings`).
- **Write (admin):** admin form (client) → Hono RPC → validate (Zod) → auth check → rate limit → service → DB → `revalidateTag` for affected tags → response.
- **Theme:** theme mode and accent live in site settings; the root layout writes them as CSS variables and a `data-*` attribute on `<html>` on the server so there is no flash.

## 8. Security, auth and performance

- Better Auth: email + password plus 2-step code for the single owner. Sessions are cookie-based, `httpOnly`, `secure`, `sameSite`. Admin routes and all mutating API routes require a session; enforced in Hono middleware and again in admin layouts.
- Rate limiting in Hono middleware (Postgres-backed, see 8b) with separate budgets: sign-in and TOTP (strict), contact form (strict, plus honeypot), upload, general API.
- Validation: every API input validated with Zod; uploads checked for type and size; output sanitized for rich text (blog); CSP and security headers set in Next config.
- Performance: cached reads with tags, indexed queries (no N+1; verified with query logging in tests), `next/image` with correct sizes, `next/font`, streaming with Suspense around slow regions, small client bundles (check with bundle analyzer), HTTP caching headers on public API reads.
- Contact form: validate, rate-limit, honeypot check, store in the inbox table. There is no email notification; the admin shows an unread count and badge.

## 8b. Environment and admin-managed configuration

The deployment environment contains **only** these four variables:

| Variable | Purpose |
|---|---|
| `BETTER_AUTH_SECRET` | Better Auth signing/encryption secret |
| `BETTER_AUTH_URL` | Better Auth base URL |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL (metadata, OG, sitemap, canonical links) |
| `DATABASE_URL` | Neon Postgres connection string |

Everything else lives in the database and is edited in the admin. Consequences (my calls, marked for review):

- **Secrets in the database** (for example the GitHub token for the heatmap) are stored encrypted (AES-GCM, key derived from `BETTER_AUTH_SECRET` with a stored salt) and never returned by the API after saving. Rotating `BETTER_AUTH_SECRET` requires re-entering them; the admin shows a clear "re-enter" state.
- **Images** are stored in **Cloudflare R2**. Storage settings (account ID, bucket, access key ID, secret access key, public base URL) are managed in Admin → Settings → Storage; the secret is encrypted as above and never returned. A "Test connection" action verifies them. Until storage is configured, uploads are disabled and the admin shows a clear banner. Uploads use presigned PUT URLs (browser to R2; the bucket needs a CORS rule allowing the site origin, and the admin shows the exact rule to paste) so Vercel's request-body limit (about 4.5 MB) does not apply. After upload a server step reads the original from R2, creates WebP variants with `sharp`, and stores their keys in the database. Public images are served directly from the R2 public base URL (custom domain or r2.dev). Because that host is only known at runtime, images use a custom `next/image` loader that maps width to the matching pre-built variant, instead of Next's build-time `remotePatterns`. The code goes through a storage-driver interface (R2 is the only driver in v1).
- **Rate limiting** uses Postgres counters, not Redis. It is applied to sensitive routes (sign-in, TOTP, contact, upload) and coarse-limited elsewhere in memory, so normal reads cost no extra database round trip.
- **No email means no email-based recovery.** Account recovery is by TOTP backup codes. As a last resort, a local script `pnpm owner:reset` (run by the owner with `DATABASE_URL`) resets the owner credentials.
- **First owner creation** is a local script, `pnpm owner:create`, not a public setup page, so nobody can claim the admin first. Public sign-up stays disabled.
- Vercel's own system variables (such as the deployment URL) are not counted and are not used for app logic.

## 9. Design system and pixel-perfect pipeline

Order of work: **design system first**, then screens.

1. Extract tokens from Figma Foundations (colors Light/Dark, five accent ramps, type styles, spacing, radius, shadows) into CSS variables and the Tailwind theme. Dark mode and the other four accent ramps are still to be extracted (see `docs/figma-design/analysis.md`).
2. Initialize shadcn with `--pointer` and map shadcn tokens to Plinth tokens, then restyle/extend shadcn primitives to match Figma exactly. Components come from `03 · Components`: nav, buttons, icon buttons, inputs, forms, cards, toasts, dialogs, menus, badges, tabs, avatars, empty states, skeletons, 64 cover backgrounds, sticky navbar, and admin shell components.
3. For each component: read the Figma node with `get_design_context` (and variant screenshots), implement, then verify with a **visual comparison** (Playwright screenshot of the component in a dev-only gallery route vs the Figma screenshot of the same node) with a strict pixel threshold. States and variants from Figma (Default/Hover/Focus/Pressed/Disabled, etc.) are all covered.
4. Screens are then assembled from these components at 1920, 1440, 768 and 390 (admin 1440 and 390), Light and Dark, accents.

Handling rules:

- Figma output is a reference, not final code: adapt to the project's components and tokens, never paste raw absolute-positioned output.
- Assets (images, SVGs) are downloaded into the repo; temporary Figma URLs never reach code.
- Figma access goes through the Figma MCP (the local desktop server and the hosted one). Where design extraction is heavy or ambiguous, delegate to a subagent on Opus 5.5.
- Any Figma inconsistency found (for example, the Caption style label says Regular but renders Medium) is logged in `docs/figma-issues.md` and resolved with the owner, not guessed.

## 9b. Cover backgrounds: React Bits used directly

The 64 "Cover BG / ..." components in Figma (page 03, section `133:312`, node index in `docs/figma-design/nodes/03-components.md`) are React Bits backgrounds. They are **not** recreated from Figma. The real React Bits components from https://reactbits.dev/c/backgrounds are used as they are. Figma is only the reference for where they appear and how the picker looks.

Rules:

- **Source:** install each background from React Bits (the TypeScript + Tailwind variants through the shadcn registry/CLI where React Bits offers it, otherwise by copying the component source as React Bits documents). Exact install commands and the dependency list (for example `ogl`, `three`, `gsap`) are confirmed in Phase 0 from the React Bits docs. Components live under `features/cover-backgrounds/components/`, one folder per background, untouched except for the wrappers below.
- **Mapping:** a spec table `docs/features/cover-backgrounds/spec.md` maps every one of the 64 Figma names to its React Bits component and the props that reproduce the Figma look (colors, speed, density). A missing or renamed component is raised with the owner, not replaced silently.
- **Storage:** the admin stores the selected background key and its props in the database (Profile and hero, and the "Choose cover background" screens). Colors default from the active accent and theme.
- **Performance (most of these are WebGL/canvas):** client-only, loaded with `next/dynamic` (`ssr: false`) and only the selected background is ever loaded; the picker lazy-loads thumbnails and does not mount 64 live canvases at once. Rendering pauses when off-screen (IntersectionObserver) or when the tab is hidden, honors `prefers-reduced-motion`, and falls back to a static poster image (generated per background and stored with the app) while loading, on unsupported devices, and for social/OG use. The hero text stays server-rendered so SEO and LCP do not wait for the background.
- **Testing:** animated canvases cannot be pixel-compared against Figma frame by frame. Tests cover: each of the 64 mounts without errors, lazy loading and unmounting, reduced-motion and poster fallback, pause when hidden, admin selection saved and rendered on the public hero, and a visual check of the poster and of the hero layout around the background.

## 10. Rendering and client/server strategy

Default: **server component**. A client component needs a reason written next to it.

| Area | Strategy |
|---|---|
| Public pages (home, lists, details, about, contact, legal, 404) | Server rendered, cached with tags; client islands only for interaction |
| Client islands on public pages | Sticky navbar with scroll progress and active section, mobile sheet menu, project hover/dim, experience accordion, gallery lightbox, contact multi-step form, back-to-top, Lenis and Motion |
| Admin | Server-rendered shells and data loading; client components for editors, drag-reorder, uploads, forms, toasts, dialogs |
| nuqs | URL state for anything shareable or reload-safe: admin list filters, search, tabs, pagination, blog filters, lightbox open/index, contact-form step |
| Zustand | UI state that crosses components: admin unsaved-changes draft and "leave without saving" guard, toast queue, mobile sheet state, upload queue. Not for server data |
| Hybrid | Where a page mixes static-cacheable content and per-visit interaction, use cached server data plus a small client island or Suspense streaming |

## 11. Testing strategy (quality is not negotiable)

Vertical phases: each feature slice is finished end to end (schema, API, admin, public pages, tests, docs) before the next starts, and each slice is only "done" when its Definition of Done is met.

Layers:

- **Unit/component:** Vitest + Testing Library for schemas, services, utilities, stores, and components (states, variants, accessibility roles, keyboard).
- **API/integration:** Hono `app.request()` against a real Postgres test database (Neon branch or local container), covering auth required, validation errors, success paths, rate limiting, revalidation calls, and query counts.
- **End to end:** Playwright for full journeys (sign in with 2-step, create/edit/delete content in admin and see it on the public site, contact form to inbox, galleries/lightbox, navigation on scroll).
- **Visual:** Playwright screenshots compared against Figma references at 1920, 1440, 768, 390 (admin 1440, 390), Light/Dark, key accents, and all component states.
- **Accessibility:** axe checks in e2e and component tests; keyboard and focus-ring checks.
- **SEO checks:** tests assert metadata, OG tags, JSON-LD, sitemap and robots per page; OG image routes return images.
- **Performance and security checks:** Lighthouse/bundle budgets in CI-style script; auth, rate-limit and validation negative tests.

Visual comparison uses two layers (see the master plan): a strict layer of geometry and computed-style assertions against Figma values, and a screenshot layer against committed Figma baselines with a tolerance calibrated once in Phase 1 (text anti-aliasing differs between Figma and browsers, so a raw zero-pixel diff is not achievable).

Traceability so no case is missed: every feature has a spec in `docs/features/<feature>/spec.md` with numbered cases (`EXP-001` and so on, covering happy path, validation, empty/loading/error states, permissions, responsive behavior, theme/accent, SEO, a11y). Each case maps to at least one test whose name carries the id. A script fails the check if a spec id has no test. Time is not a constraint; the Definition of Done is.

## 12. SEO

- Per-page `generateMetadata` driven by DB fields (title, description, OG/Twitter fields, canonical, noindex) with sensible site-wide defaults from settings.
- Dynamic OG images via `next/og`, per page type (home, project, experience, blog post), using Plinth fonts and the active accent.
- `sitemap.ts` and `robots.ts` generated from the database; JSON-LD (Person, WebSite, BlogPosting, Project/CreativeWork); semantic HTML, correct heading order, descriptive alt text, `lang`.
- Admin pages are `noindex`.

## 13. Performance and API optimization

Cache tags with targeted revalidation, selective column queries and indexes, pagination, image optimization (pre-built WebP variants on R2 + custom `next/image` loader), streaming with Suspense, small client bundles, request-scoped DB connection reuse (Neon serverless driver), ETag/Cache-Control on public GETs, and rate limiting as in section 8. Budgets are defined in the plan and checked in the test suite.

## 14. Repository and agent tooling

- `.mcp.json` (project root): Next.js DevTools MCP, shadcn MCP, Chrome DevTools MCP. Also the Figma desktop MCP entry (my call), since Figma access is central.
- `.claude/`: references to the project docs and superpowers material. My call: real files live in root `docs/` (specs and plans under `docs/superpowers/`); `.claude/docs` and `.claude/superpowers` point to them (symlinks), and a root `CLAUDE.md` imports the key docs.
- `.claude/skills/`: install the GitHub skill, the shadcn/ui skill, and other skills needed for the stack (Next.js and React best practices, Better Auth, Hono, Drizzle, Playwright). Exact set and installer are verified in Phase 0.
- **Token control:** `.claude/settings.json` denies read access to `.next/**`, `node_modules/**`, build/test output (`coverage`, `playwright-report`, `test-results`, `.vercel`) and lockfiles where useful; those paths are also git-ignored.
- `CLAUDE.md` holds short project rules (stack, architecture rules, commands, "client component needs a reason", "never hardcode content").

## 15. Documentation and planning

Everything under `docs/`, in English:

- `docs/figma-design/analysis.md` (exists), `docs/figma-issues.md`
- `docs/superpowers/specs/` (this design and later designs), `docs/superpowers/plans/` (implementation plans)
- `docs/features/<feature>/spec.md` and `plan.md`: feature-wise specs (with numbered test cases) and plans
- `docs/architecture.md`, `docs/testing.md`, `docs/deployment.md`

This design is the top-level document. Feature specs and plans are written phase by phase (the plan step follows this approval).

## 16. Phases (vertical)

- **Phase 0, tooling and scaffolding:** docs structure, `.mcp.json`, `.claude` setup and skills, access rules, Next.js init, TypeScript/lint/format, Vitest, Playwright, DB and test DB setup, env handling, Vercel project link. Verify the shadcn `--pointer` flag and exact skill installers here. Confirm the React Bits install method.
- **Phase 1, design foundation:** tokens (including Dark and all five accents), fonts, shadcn init, all Figma components with visual tests, dev component gallery.
- **Phase 2, platform core:** database base schema and seed, Hono app and middleware, Better Auth with 2-step, rate limiting, site settings and theme, SEO infrastructure, cache and revalidation helpers.
- **Phase 3, admin shell:** sign in, 2-step, shell (sidebar, topbar, save bar, mobile bars), overview, settings, sections and layout.
- **Phase 4 onward, one vertical slice each** (admin editor, public pages at all sizes, tests, docs): profile and hero; experience (with gallery and lightbox); projects; education; tech stack; blog; messages and contact form; home page assembly (including GitHub heatmap); about, contact, legal, 404.
- **Final phase:** mobile admin completion, states and flows pass, marketing pages as needed, accessibility and performance audits, security review, SEO audit, deployment hardening.

The responsive sizes are built inside each slice, not deferred to the end.

## 17. Left to the builder

Exact library versions, directory-level details, Drizzle table design and indexes, the visual-diff threshold values, how the dev component gallery is excluded from production, the Tiptap extension list and toolbar details (fixed in the shared component), the exact list of Hono middleware order, seed data content, and the precise skills to install.

## 17b. Calls made after the builder check (my calls, marked for review)

- **Figma access and baselines:** Figma MCP is reachable now. To make visual tests independent of live access, reference PNGs exported from Figma are committed under `e2e/figma-baseline/` (per component, state and screen size). Visual tests compare against these files, not live Figma.
- **Missing Figma screens:** the Figma admin has list screens for Education and Tech stack and no separate editors for them. Rule: before each slice, its spec lists the Figma nodes it uses. If a needed screen is not in Figma, the builder stops and asks the owner; it does not invent UI. For simple cases (for example Education and Tech stack add/edit) the intended reuse of existing Figma dialogs, sheets and form components is proposed in the slice spec for owner approval first.
- **Sections and layout model:** a fixed set of section types matching the Figma navigation tabs (Experience, Projects, GitHub, Stack, Education, Blog) that can be enabled/disabled and reordered, with per-section titles and copy editable. No new section types can be created in v1.
- **GitHub heatmap data:** a GitHub username stored in site settings; contributions fetched server-side from the GitHub GraphQL API using a server token from env, cached and revalidated daily (and on settings save). If the fetch fails, the last cached data is shown, and the empty state from Figma otherwise.
- **Rich text (every long-text field):** one shared Tiptap editor component, `shared/ui/rich-text-editor`, is the only rich-text editor in the project and is reused in every admin editor that has formatted text (blog posts, about, experience and project descriptions, and any other long-text field). It is a client component, lazy-loaded with `next/dynamic` so it never ships to public pages, and it is styled to the Figma "Write post" screen. Its extension set is fixed in one place, so every editor behaves the same. Content is stored as Tiptap/ProseMirror **JSON** (changed from the earlier Markdown call, because it is Tiptap's native format and avoids lossy conversion). Public pages render it on the server with a matching `RichTextContent` component (`generateHTML` from the same extension set, so only allowed nodes and marks can appear, links are validated, `rel` and `target` are enforced); no editor code runs in the browser for visitors. A plain-text excerpt is derived on save for SEO descriptions and OG images. Inline images use the R2 upload flow.
- **Single owner, single language:** final for v1. No tenant or locale columns.
- **Provisioning:** the Neon and Vercel connections already exist for this account. The owner creates the Cloudflare R2 bucket and an API token and enters them in the admin (nothing for R2 goes in env). Upstash, Resend and Vercel Blob are not used (see section 8b).

## 18. Owner decisions recorded (2026-11-24)

- Requirement number 7 was only a numbering gap in the list (it went 1–6, then 8). Nothing is assumed missing; the owner can add one later.
- Pages stay on Next.js file-based routing; Hono owns every `/api` route. Confirmed. The goal is a plain Vercel deploy with an exposed HTTP API (reads public, writes behind auth).
- Before each slice starts, the builder asks the owner for the Figma node links for that module (including Education and Tech stack, whose screens exist in Figma).
- 2-step is TOTP only. No Resend, no email.
- Environment is limited to four variables (section 8b). Anything else a feature needs is managed from the admin.
- Cover backgrounds use React Bits components directly (section 9b).
- File storage is Cloudflare R2, not Vercel Blob; its credentials are managed in the admin (Settings → Storage).
- Package manager is pnpm.
- Dark-mode and the other four accent ramps are extracted first thing in Phase 1.
- Figma's React Bits components (the 64 cover backgrounds) are implemented with the real React Bits components, not rebuilt (section 9b).