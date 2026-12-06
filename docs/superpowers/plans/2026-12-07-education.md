# Education (EDU) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Branch `feat/education` (stacked on `feat/projects`). Commit only when the owner asks; no deploy until the phase ends.

**Goal:** Deliver the Education slice end to end (data, logo media, API, admin desktop list with the side-panel editor, admin mobile, the public home section, JSON-LD and the admin integrations) by reusing what Experience and Projects built. Education is a short-entry feature: Save publishes, no slug, no detail or list page, no gallery, no rich text, no bulk (OD-158, OD-166), so this plan is shorter than theirs.

**Architecture:** one table `education` plus a single-row `education_order`, a cached tagged read behind one visibility module, Hono admin and public routes mounted in `src/server/app.ts`, an admin list whose editor is a URL-state side sheet (`?edit=`), and a server-rendered home section with no client island. The side-sheet editor frame and the logo field are extracted into the admin-only `content-editor` kit so the Tech stack slice can reuse them.

**Tech stack:** Next.js App Router (server components), Hono, Drizzle + Neon (test branch only), Zod, nuqs, Zustand (unsaved-changes store), Radix (Sheet, Dialog), sharp (shared image pipeline), Vitest, Playwright, Tailwind v4.

**Spec:** `docs/features/education/spec.md` (`EDU-001`..`EDU-087`). Owner questions `OD-158`..`OD-170` (`docs/figma-issues.md`): build the current defaults.

**Read first:** `CLAUDE.md`, `docs/figma-design/README.md` (grep `docs/figma-design/nodes/`, never read those files whole), `docs/testing.md`, `docs/architecture.md`, the Experience and Projects specs and plans (`docs/superpowers/plans/2026-12-05-experience.md`, `2026-12-06-projects.md`; "as EXP-0xx" / "as PRJ-0xx" means exactly that behaviour), then the code you reuse: `src/features/projects/{server,api,lib}` (newest service, registrations and route patterns), `src/features/experience/components/admin/{basics-card.tsx,logo-tile.tsx}` and `components/public/company-logo.tsx` (logo row and tile), `src/features/experience/server/media.ts` (logo spec), `src/features/content-editor/**`, `src/shared/lib/{use-reorder-list.ts,use-serial-saves.ts,rasterize-svg.ts}`, `src/shared/ui/{sheet,bottom-sheet,segmented-control,section-header,page-row}`, `src/features/admin-shell/components/{leave-dialog.tsx,admin-skeleton-list.tsx,admin-content-list.tsx}`, `src/features/storage/server/{image-pipeline.ts,key-references.ts}`, `src/server/cache/{tags.ts,commit.ts}`, `src/features/sections/{lib/section-meta.ts,server/summary-registry.ts}`, `src/features/seo/server/json-ld.tsx`, `src/features/projects/lib/json-ld.ts`, `src/app/(site)/page.tsx`.

## Global constraints

- Test-first. Every test title carries exactly one case id (`[EDU-031] the handle is aria-disabled for Move up on the first row`); never a range or a list in a title. A case is delivered only when a test asserts what its spec line says; add it to the spec's `**Delivered:**` line only then (ranges allowed there), with a one-line note per task. Do not add a `Delivered:` line until the first id is proven (`check-spec-coverage` rejects an empty or non-id list).
- Figma comparisons for every screen and state a task names: the **strict layer** (`expectMatchesFigma` with values read from the node into a `<name>.figma.ts`, radius and border included) **and** the **visual layer** (`expectScreenshotMatchesFigma` against a 1x baseline exported with the hosted Figma MCP `get_screenshot` into `e2e/figma-baseline/education/<name>.png`, registered in `e2e/figma-baseline/manifest.json`). Visual in Light/default accent; strict also in Dark and one non-green accent. Undrawn parts (OD list per task) get the strict layer against the nearest drawn look only. The local Figma desktop MCP is down: use `mcp__claude_ai_Figma__*` (`create_session` first). If Figma is unreachable, mark the baseline MISSING in the report; never fabricate one. Masks and budgets go into `docs/testing.md`.
- Visibility is one rule set (EDU-008) in `src/features/education/lib/visibility.ts`, used by the cached read, the API, the section, the navbar link, JSON-LD, the summary, the nav count and the overview. One test per consumer proves it (a hidden entry fixture reaches none of them).
- Sample data only in `src/server/db/seed-sample.ts`. Never connect to the `.env.local` database (the owner's live DB); DB tests run on the test branch (`pnpm db:migrate:test`, `*.db.test.ts`). Migrations are additive only (`0011_*` via `pnpm db:generate`).
- Server components by default; each `"use client"` file starts with a one-line reason. Features import each other only through `index.ts` / `client.ts(x)`; `shared` never imports `features`; Education never imports `@/features/experience` or `@/features/projects`: what it needs is moved in Task 1.
- Cache: one tag `cacheTags.education = "education"`; create, save, delete and reorder go through `commitAndRevalidate([cacheTags.education], …)` when public content can change (EDU-003..EDU-005, EDU-007); media cleanup runs after the commit and after revalidation.
- Writes are version-checked (entry `version`, `education_order.version`); 409 changes nothing.
- Do not touch the 38 uncommitted format-only files in the working tree, except `src/app/(admin)/admin/(shell)/education/page.tsx`, which Task 4 replaces (its pending change is format-only; say so in the report). Never stage wholesale.
- Before reporting a task done: `pnpm lint`, `pnpm typecheck`, `pnpm test`, the task's Playwright projects, `pnpm check:spec-coverage`; `pnpm verify`, `pnpm build` and `scripts/check-prod-routes.mjs` at the end of Task 6.

## Review focus

Reviewers check these first (lessons from the Experience and Projects reviews):
1. **Visibility parity:** every public surface (cached read, `/api/education`, home section, navbar link, JSON-LD, counts, overview) goes through `lib/visibility.ts`; a hidden entry never appears in any public answer or cached response.
2. **Real page-vs-API test (EDU-022):** the e2e compares what the browser renders on `/` with the `GET /api/education` JSON. Comparing a function with itself (the PRJ-022 Task 3 mistake) does not count.
3. **Publish-then-fetch tests load pages BEFORE the write (EDU-064):** load `/` first so a stale cached page exists, then save through the admin API, then reload until the change shows. A test that only loads after the write cannot catch a skipped revalidation (the PRJ-070 / EXP-068 blind spot).
4. **Static rendering:** `/` stays static (`check-prod-routes.mjs`); the section is a server component with no client island and reads only the tagged cached query.
5. **No proxy, no detail routes:** Education adds no proxy matcher and no route-status read (OD-166). If a later change adds one, it must use the shared `withStatementTimeout` / `withDeadline` helpers and fail open, as PRJ-070. Likewise no `opengraph-image` route is added; were one added, it renders per request (`connection()`) and answers 404 for hidden content (EXP-068 final review item 7).
6. **Media lifecycle:** the `education` key reference source is registered and in `REQUIRED_UPLOAD_KEY_SOURCES`; cleanup only after commit and revalidation, only for keys nothing references, never fails the request; an Experience or Projects key is never deleted by an Education cleanup and the reverse.
7. **Version control:** save, delete and reorder reject a stale version with 409 and write nothing; reorder rejects a mismatched id set; the client's order saves queue through `useSerialSaves` (a failed save drops the queued ones and reverts).
8. **Accessibility:** the sheet is a labelled dialog with focus trap and return; reorder handles `aria-disabled` at the ends with the live region; radio-group Type control; every helper and error wired with `aria-describedby`; 44px targets on mobile; axe at 1440 and 390, Light and Dark.
9. **Non-Latin text:** Bengali/Arabic/CJK institution names validate by code points, render unclipped, produce a sensible initials tile (first grapheme), and are escaped in JSON-LD. Education has no slugs or categories, so there is nothing to hash.
10. **Refactor safety (Task 1):** Experience and Projects behaviour and pixels unchanged; their unit, DB and e2e suites (with strict and visual layers) stay green with only import paths changed.
11. **Figma fidelity:** every named node has both layers; undrawn parts list their OD id; no fabricated baselines; the public card dashes (`-` on the badge, `–` in the admin row) are as drawn.

## Reused vs new

| Need | Reused (from) | New |
|---|---|---|
| Logo upload and processing | presign route (MED-004), `processImageUpload`, `rasterizeSvgToPng`, the Experience logo variants `-w128|256` | `LOGO_VARIANTS` moved to `storage` (Task 1); `processEducationMedia({ key, kind: "logo" })` |
| Logo editor row | Experience `LogoRow` + `LogoTile` | moved to `content-editor` as `LogoField` / `LogoTile` with label props (Task 1) |
| Public logo tile | Experience `CompanyLogo` (40/56, initials, OD-95) | moved to `src/shared/ui/org-logo` (Task 1); padded `institution` frame variant (56/40, 48/35) added in Task 6 |
| Media cleanup | `isUploadKeyReferencedAnywhere`, `registerUploadKeyReferenceSource` | `education` source, required |
| Side-panel editor | shared `Sheet` (right side, 312 today), `BottomSheet`, `LeaveDialog`, `useUnsavedChanges`, `OfflineBanner`, `adminFetch`, `showApiErrorToast` | `content-editor` `SideSheetEditor` frame from `97:3186` (480 wide; header, scrolling body, footer; mobile = full-height bottom sheet), Task 4 |
| Form controls | `Input`, `SegmentedControl` (`116:5439`), `Switch`, the styled native select of the Experience Employment type and the Projects Type fields | `SelectField` extracted into `content-editor` (Task 1) and used for the year selects |
| Reorder | `useReorderList`, `useSerialSaves` | none |
| Admin list frame | `AdminPageFrame`, `AdminSkeletonList`, `EmptyState`, `StatusBadge`, `IconButton`, `Dialog` | list card and row (`97:3153`) |
| Service patterns | Projects service (version checks, order table, `commitAndRevalidate`, pg error mapping) | `education` tables and service (no draft, no slug) |
| Page chrome | `SectionHeader` (no link), `page-row` / `HatchRow`, navbar link registry, `homepage_layout`, `SECTION_META.education` | `EducationSection`, `EducationItem` |
| Registries | `registerSectionSummary`, `registerAdminNavCount`, `registerOverviewSource`, `JsonLd` | credential JSON-LD builder |

## Tasks

### Task 1: Shared extraction, refactor only (no EDU cases)

Goal: make the Experience logo pieces and the styled select reusable without changing Experience or Projects behaviour or pixels.

Files:
- `src/features/content-editor/components/{logo-field.tsx,logo-tile.tsx,select-field.tsx}` (+ `client.tsx` exports, moved tests). `LogoField` is Experience's `LogoRow` with the label, helper, test id and `alt` as props.
- `src/shared/ui/org-logo/{org-logo.tsx,index.ts}` (moved `CompanyLogo`; Experience keeps a re-export or switches imports).
- `src/features/storage/server/image-pipeline.ts` (or a sibling `media-specs.ts`): `LOGO_VARIANTS` and the logo byte limit, imported by `experience/server/media.ts`.
- Experience `basics-card.tsx` and Projects `category-field.tsx` / Experience employment type switch to `SelectField` only if their markup is the same; if the two differ, extract only the shared trigger styles and say so in the report.

Interfaces:
- `LogoField({ label, name, logoUrl, hasLogo, fileName, uploading, disabled, helper, onFile, onRemove, error, testId })`.
- `OrgLogo({ name, logoUrl, size: 40 | 56 })` (variant added in Task 6).
- `SelectField({ id, label, value, options: { value, label }[], onChange, describedBy, invalid, disabled })`.

Tests: moved tests keep their `[EXP-…]` / `[PRJ-…]` titles; a unit test for `SelectField` props. Run the Experience and Projects admin desktop, mobile and public e2e with their strict and visual layers: zero new diffs.

### Task 2: Data, service and logo media (EDU-001..EDU-009, EDU-010 server part, EDU-011, EDU-013)

Files: `src/server/db/schema/education.ts` (+ index export; migration `0011_*` via `pnpm db:generate`), `src/server/cache/tags.ts` (`education: "education"`), `src/features/education/{schemas/education.ts,server/queries.ts,server/service.ts,server/media.ts,server/key-references.ts,server/errors.ts,lib/visibility.ts,lib/format.ts,index.ts}`, `src/features/storage/server/key-references.ts` (`"education"` in `REQUIRED_UPLOAD_KEY_SOURCES`), `src/server/app.ts` (import the feature so cleanups see the source), `src/server/db/seed-sample.ts` (the sample entry), tests `src/features/education/__tests__/*.test.ts` and `*.db.test.ts`.

Interfaces:
- `educationTypes`, `educationInputSchema` (`{ type, degree, institution, location, startYear, endYear, result, logoKey, visible }`), `type EducationInput`, `type AdminEducation` (+ `id`, `version`, `position`, logo URLs, `updatedAt`), `type PublicEducation` (EDU-021 allow-list), `EDUCATION_LIMITS`.
- `getVisibleEducation(): Promise<PublicEducation[]>` (cached, tag `education`).
- `visibleEducation(list)` in `lib/visibility.ts`; `yearsBadge(e)`, `adminYears(e)`, `programLine(e, now)`, `institutionLine(e)` in `lib/format.ts` (pure).
- `readAdminEducationList()`, `readAdminEducation(id)`, `createEducation(input)`, `saveEducation(id, input, version)`, `deleteEducation(id, version)`, `reorderEducation(ids, version)`; results typed `{ ok: true, … } | { ok: false, code }`.
- `processEducationMedia({ key, kind: "logo" })`; `cleanupEducationMedia(beforeKeys, afterKeys)` (after commit, best effort).

Tests (one case each): validation limits including code-point lengths for a Bengali name and the year rules (EDU-006); create at the top and order version bump (EDU-003); save read-back through `getVisibleEducation()` after revalidation and no revalidation for a hidden-to-hidden save (EDU-004); stale-version 409 for save and delete with nothing written; delete compacts positions (EDU-005); order 409 for a stale version and a mismatched set (EDU-007); visibility module (EDU-008); every format rule including ongoing, equal years, future end and each type (EDU-009); missing table returns `[]` (EDU-002); logo processing through the storage fake driver, magic bytes refusing SVG markup, variants and original deletion (EDU-010, EDU-011); cross-feature reference protection and cleanup failure never failing the request (EDU-013).

### Task 3: Hono API and registrations (EDU-010 route part, EDU-012 API part, EDU-020, EDU-021, EDU-023, EDU-076, EDU-077)

Files: `src/features/education/api/education-routes.ts` (`adminEducationRoutes`, `publicEducationRoutes`, `type EducationDeps`), mount in `src/server/app.ts`, `src/features/education/server/{registrations.ts,overview.ts,public-view.ts}`, the route table check, tests `education-routes.test.ts`, `education-routes.db.test.ts`, `education-registrations.test.ts`.

Interfaces: routes of EDU-020/021 with `requireOwner` (second factor), the origin check and `bodyLimit` 64 KB; `registerEducationHooks(deps)` calling `registerSectionSummary("education", …)`, `registerAdminNavCount("/admin/education", …)`, `registerUploadKeyReferenceSource("education", …)`; `registerEducationOverview(deps)` calling `registerOverviewSource({ id: "education", stats, activity })`. No `registerSitemapSource`, no `registerSeoRule`, no proxy matcher (OD-166, OD-168).

Tests: 401 for each route group without the owner or without the second factor; 403 on a cross-origin write; 413 over 64 KB; 400 field paths; 404 unknown id; 409 stale; the public payload has exactly the allow-listed keys (no `id`, `version`, `updatedAt`, `logoKey`) and the cache header; a hidden entry is absent; `storage_not_configured` 409 and the 429 budget answer on media process; the route table lists every admin route as owner-only; each registration's output ("1 entry", "2 entries", the nav count, overview stats and activity) and that each uses the visibility module.

### Task 4: Admin desktop (EDU-012 editor part, EDU-030..EDU-038, EDU-085 desktop)

Files: `src/app/(admin)/admin/(shell)/education/{page.tsx,loading.tsx}` (replaces the placeholder), `src/features/content-editor/components/side-sheet-editor.tsx` (new shared frame: header with title, subtitle and close; scrolling body; footer slot; 480 wide at `lg` and up, full-height bottom sheet below; Leave dialog hook-up), `src/features/education/components/admin/{education-admin.tsx,education-list.tsx,education-row.tsx,education-sheet.tsx,education-form.tsx,education-admin.figma.ts}`, `src/features/education/lib/admin.ts` (form state, dirty field count, client validation from the shared schema), `src/features/education/client.tsx`, `e2e/admin/education.spec.ts`.

Interfaces: `EducationAdmin({ initial: AdminEducation[], storageConfigured })` (client: list state, nuqs `?edit=`, reorder, sheet); `SideSheetEditor({ open, title, description, onRequestClose, footer, children, dirtyCount })`; `EducationForm({ value, onChange, errors, logo })`.

Figma, strict + visual each (Light; strict Dark and violet): page `97:2996` content (page header `97:3147`, Add education `97:3138`, list card `97:3152`, row `97:3153`, tip `97:3179`), sheet `97:3186` (header `97:3187`, Type `97:3196`, Degree `97:3205`, Institution `97:3218`, Location `97:3231`, Years `97:3246`, Result `97:3273`, Show on site `97:3286`, footer `97:3292`) with the sample entry; strict only (undrawn, nearest look): logo row (`100:5222` look, OD-159), new-entry header and footer (OD-165), empty state (`101:4484` look), Course and Certificate field labels (OD-162). Also strict + visual on the existing Sections row `91:1502` ("1 entry") and the sidebar Education count once the slice feeds them.

e2e journeys (one case id per test): add an entry and see it at the top with "Published"; edit and save, then the row updates; reorder by pointer and by keyboard with `aria-disabled` at the ends and the live region; a failed order save reverts and drops the queued save; 409 from a second tab on save and on delete; delete through the confirm; `?edit=<id>` reload reopens the sheet and Back closes it; an unknown id toasts and closes; dirty close (×, Esc, scrim, Back) asks the leave dialog; storage not configured disables the logo row with the settings link; SVG logo rasterised before upload (reuse the EXP-010 e2e approach: the browser's storage traffic answered by the test); offline banner disables Save; axe on list, sheet (new and edit), delete and leave dialogs, Light and Dark.

### Task 5: Admin mobile (EDU-050, EDU-051, EDU-085 mobile)

Files: `src/features/education/components/admin/{mobile-education-list.tsx,mobile-education.figma.ts}` (the editor is the same `SideSheetEditor` in its bottom-sheet form; the footer uses `MobileActionBar`), the app bar override keyed by pathname ("Education", back, "+" to `?edit=new`), `e2e/admin/education-mobile.spec.ts` (390x844, `hasTouch`).

Figma: the Content row `108:4952` with its count and summary, strict + visual (Light; strict Dark). Undrawn (OD-166), strict only: list cards (`108:5117` card look), the bottom-sheet editor (`109:4940` field look), Mobile Action Bar. Assertions: 44px targets; no horizontal overflow; long-press reorder (emulated touch, no scroll while dragging, swipe scrolls) and keyboard reorder from the icon tile; the card opens the editor; the dirty-close rule; the focused field scrolls into view; axe on the list, the open editor and both dialogs in Light and Dark. EDU-052 (Create sheet item) is not built here; note it in the report.

### Task 6: Public section, JSON-LD, sweep and docs (EDU-022, EDU-060..EDU-065, EDU-075, EDU-086, EDU-087)

Files: `src/features/education/components/public/{education-section.tsx,education-item.tsx,education-public.figma.ts}`, `src/shared/ui/org-logo/org-logo.tsx` (padded `institution` frame variant: 56/40 and 48/35, initials fallback using the first grapheme), `src/features/education/lib/json-ld.ts` (`educationJsonLd(list)`), `src/app/(site)/page.tsx` (render at the layout position, navbar link, JSON-LD respecting the Structured data switch), `scripts/check-prod-routes.mjs` (no change expected; `/` must stay static), `e2e/education/{section,seo}.spec.ts`, `docs/testing.md` (masks and budgets), `docs/architecture.md` (side-sheet editor kit, org logo, Education without routes), `docs/figma-issues.md` (implementation notes), the spec's `Delivered:` line.

Interfaces: `EducationSection({ entries, title, intro })` (server), `EducationItem({ entry, headingLevel })` (server; reused by the About slice later), `educationJsonLd(entries): Record<string, unknown> | null`.

Figma, strict + visual at 1920, 1440, 768 and 390 (Light; strict Dark and violet at 1440 and 390): divider + header + content rows `55:355`/`54:3739`/`54:3741`, `2019:2523`/`2019:2524`/`2019:2527`, `65:4109`/`65:4110`/`65:4113`, `65:2213`/`65:2214`/`65:2217`, with the sample entry (logo uploaded through the fixture, empty result). Strict only (undrawn): a Course item and a Certificate item (OD-162), the initials fallback, an ongoing entry's badge.

Assertions: section rendered at its layout position with `id="education"` and the navbar link, skipped with none visible or the section hidden (EDU-060, EDU-065); card content and format rules on the rendered page (EDU-062); the rendered cards equal `GET /api/education` with a hidden entry and an ongoing course in the fixture (EDU-022); publish-then-fetch: load `/` first, then create, rename, hide and reorder through the admin API, reloading `/` until each change shows (EDU-064); `/education` and `/education/x` answer 404; JSON-LD present with the switch on, absent with it off or no visible entry, a hidden entry absent, a `</script>` institution name escaped, a Bengali name intact (EDU-075); axe on `/` at 1440 and 390, Light and Dark, and a Bengali institution name unclipped (EDU-086); `pnpm build` then `check-prod-routes.mjs` keeps `/` static. Finish with `pnpm verify` and `node scripts/check-spec-coverage.mjs --include-in-progress` for EDU; the spec stays `in progress` only for EDU-052.
