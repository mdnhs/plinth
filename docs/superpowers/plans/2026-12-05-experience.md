# Experience (EXP) + shared rich text (RTE) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Branch `feat/experience`. Commit only when the owner asks; no deploy until the phase ends.

**Goal:** Deliver the Experience slice end to end (data, media, API, admin desktop and mobile, public home section, `/experience` list and detail, gallery and lightbox) and the one shared Tiptap editor and server renderer it needs.

**Specs:** `docs/features/experience/spec.md` (`EXP-001`..`EXP-087`), `docs/features/rich-text/spec.md` (`RTE-001`..`RTE-022`). Owner questions `OD-93`..`OD-116` (`docs/figma-issues.md`): build the current defaults.

**Read first:** `CLAUDE.md`, `docs/figma-design/README.md`, `docs/features/design-system/component-guide.md` (hosted Figma MCP; file `bzm1eqfWbHOL4v1d5t1ezK`), `docs/testing.md`, `docs/architecture.md`, the profile slice (`src/features/profile`: schemas, `server/service.ts`, `server/media.ts`, `api/profile-routes.ts`, `components/profile-editor.tsx`) and the sections editor reorder (`src/features/sections`).

## Rules for every task

- Test-first. Every test title carries exactly one case id (`[EXP-031] row menu hides Move to drafts on a draft`); one id per behaviour asserted; never a range (`EXP-030..EXP-033`) or a list in a title. A case is delivered only when a test asserts what its spec line says; add it to the spec's `**Delivered:**` line only then (ranges are allowed there, untested ids are not).
- Figma comparisons, for every screen and component state named in a task: the **strict layer** (`expectMatchesFigma` with values read from the node into a `<name>.figma.ts`, including radius and border) **and** the **visual layer** (`expectScreenshotMatchesFigma` against a 1x baseline exported with hosted `get_screenshot` into `e2e/figma-baseline/experience/<name>.png`). Visual in Light/default accent; strict also in Dark and one non-green accent. If Figma is unreachable, mark the baseline MISSING in the report; never fabricate one.
- Sample data only in `src/server/db/seed-sample.ts`. Never connect to the `.env.local` database; DB tests run on the test branch (`pnpm db:migrate:test`, `*.db.test.ts`).
- Server components by default; each `"use client"` file starts with a one-line reason. Features import each other only through `index.ts`; `shared` never imports `features`.
- Before reporting a task done: `pnpm lint`, `pnpm typecheck`, `pnpm test`, the task's Playwright projects, `pnpm check:spec-coverage`; `pnpm verify` at the end of Task 6.

## Tasks

### Task 1: Shared rich text (RTE-001..RTE-022)

Files: `src/shared/lib/rich-text/{extensions.ts,schema.ts,normalize.ts,plain-text.ts}`, `src/shared/ui/rich-text-editor/{rich-text-editor.tsx,toolbar.tsx,link-popover.tsx,index.ts,rich-text-editor.figma.ts}`, `src/shared/ui/rich-text-content/{rich-text-content.tsx,index.ts,rich-text-content.figma.ts}`, gallery entries in `src/app/(dev)/dev/components/entries/`, `e2e/design-system/rich-text.spec.ts`. Add `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-underline`, `@tiptap/extension-link`, `@tiptap/extension-image`, `@tiptap/html` (pnpm).

Interfaces:
- `richTextExtensions(): Extensions`; `richTextDocSchema: z.ZodType<RichTextDoc>`; `normalizeRichText(doc: unknown): RichTextDoc`; `isEmptyRichText(doc): boolean`; `toPlainText(doc, max: number): string`.
- `RichTextEditor({ value, onChange, label, describedBy?, placeholder?, onUploadImage? }: { value: RichTextDoc; onChange(doc: RichTextDoc): void; label: string; describedBy?: string; placeholder?: string; onUploadImage?(file: File): Promise<{ key: string; width: number; height: number }> })`, exported lazily (`next/dynamic`, `ssr: false`).
- `RichTextContent({ doc, variant }: { doc: RichTextDoc; variant: "article" | "card" })` (server).

Figma: editor field `100:5236` (toolbar idle and with Bold active), renderer `58:401` (each element), both strict + visual. Unit tests for schema, normalize, paste sanitizing, links, images, plain text; production-build check for RTE-010.

### Task 2: Data, media pipeline and service (EXP-001..EXP-012)

**Owner decision (OD-94):** logo uploads accept SVG (at most 1 MB; raster logos 5 MB). Amended after the Task 2 and 3 reviews: the server never parses or rasterises SVG. Presign rejects `image/svg+xml` for every upload and media processing accepts raster keys only (magic bytes refuse SVG markup under a raster key); the admin browser rasterises an SVG logo to PNG with `rasterizeSvgToPng` (`src/shared/lib/rasterize-svg.ts`) before upload.

Files: `src/server/db/schema/experience.ts` (+ index export, migration via `pnpm db:generate`), `src/server/cache/tags.ts` (`experience: "experience"`), `src/shared/lib/upload-key.ts` (photo `-w480|960|1600`, logo `-w128|256`, og variant shapes), `src/features/storage/server/image-pipeline.ts` (generic sharp pipeline extracted from `profile/server/media.ts`, profile keeps a thin wrapper and its tests stay green), `src/features/experience/{schemas/experience.ts,server/queries.ts,server/service.ts,server/media.ts,server/slug.ts,lib/period.ts}`, `src/server/db/seed-sample.ts` (three sample roles with gallery), tests `src/features/experience/__tests__/*.test.ts` and `*.db.test.ts`.

Interfaces:
- `experienceEditableSchema`, `type ExperienceEditable`, `type PublicExperience`, `employmentTypes`.
- `getPublishedExperience(): Promise<PublicExperience[]>`, `getPublishedExperienceBySlug(slug): Promise<PublicExperience | { redirectTo: string } | null>` (cached, tag `experience`, daily life per OD-108).
- `readAdminExperienceList()`, `readAdminExperience(id)`, `createExperienceDraft(input)`, `saveExperienceDraft(id, input, version)`, `publishExperience(id, input, version)`, `discardExperienceDraft(id, version)`, `unpublishExperience(id, version)`, `duplicateExperience(id)`, `deleteExperience(id, version)`, `reorderExperience(ids, version)`; all public-affecting writes go through `commitAndRevalidate([cacheTags.experience], …)`.
- `processExperienceMedia({ key, kind: "photo" | "logo" | "og" })`; `formatPeriod(start, end, isCurrent, now)` and `formatDuration(...)` (OD-108); `slugFromCompany(company, taken)`.

Tests: one per case for validation, version conflicts, publish revalidation read-back, redirects, order 409, media fake roundtrip (storage fake driver), reference-protected deletes.

### Task 3: Hono API and registries (EXP-020..EXP-022, EXP-076..EXP-079)

Files: `src/features/experience/api/experience-routes.ts` (`adminExperienceRoutes`, `publicExperienceRoutes`, `type ExperienceDeps`), mount in `src/server/app.ts`, `src/features/experience/server/{registrations.ts,seo-rules.ts}`, `src/features/experience/index.ts`, the import in `src/app/sitemap.ts`, tests `experience-routes.test.ts` / `.db.test.ts`.

Interfaces: routes of EXP-020/021 with `requireOwner` and the origin check; a Hono `bodyLimit` on every route that accepts rich text (no route in the app has one yet; Task 1 review: a body of 20,000 characters of text plus 5,000 nodes fits well under 1 MB, so cap those JSON bodies at 1 MB and test the 413); `registerSectionSummary("experience", …)`, `registerSitemapSource(…)`, `registerSeoRule("experience-gallery-alt", …)`, `registerCurrentRoleProvider(…)`, the sidebar/Content-sheet role count. Tests: 401 per route group, route-table check, cache headers, 404 for unpublished slug, each registration's output.

### Task 4: Admin desktop (EXP-030..EXP-043, EXP-085 desktop)

Files: `src/app/(admin)/admin/(shell)/experience/{page.tsx,new/page.tsx,[id]/page.tsx,loading.tsx}`, `src/features/experience/components/admin/{experience-list.tsx,row-menu.tsx,experience-editor.tsx,basics-card.tsx,content-card.tsx,skills-input.tsx,gallery-card.tsx,gallery-item.tsx,sharing-card.tsx,visibility-card.tsx,preview-column.tsx,*.figma.ts}`, `src/features/experience/client.tsx`, `e2e/admin/experience.spec.ts`. Add `nuqs` (adapter in the admin providers). Reorder reuses the sections pattern (pointer + keyboard + live region).

Figma, strict + visual each: list `92:1451` (Light, Dark strict, accent strict), row menu open `116:5653`, editor `2062:8518` per card (Basics `100:5203`, Content `100:5230`, Gallery `153:1113`, Search & sharing `2093:16885`, Visibility `100:5305`, Danger zone `100:5319`, Live preview `100:5325`, Ready to publish `100:5355`), SaveBar dirty `100:5372`, leave dialog `100:5374`, and every `Admin / Gallery Item` variant `152:6406`, `152:6584`, `152:6612`, `152:6630`, `152:6644`.

e2e journeys (one case id per test): create, save draft, publish and read the public page; 409 from a second tab; upload over 5 MB; storage not configured; reorder by keyboard; leave dialog; axe.

SVG logo (EXP-010, OD-94): the logo picker accepts `.svg` / `image/svg+xml` and, before presigning, calls `rasterizeSvgToPng(file)` from `@/shared/lib/rasterize-svg` (defaults: 1024 px longest side, 1 MB SVG input), then presigns and uploads the returned PNG with `kind: "logo"`. Each `RasterizeSvgError` code (`too_large`, `not_an_image`, `zero_size`, `tainted_canvas`, `timeout`, `encode_failed`) shows its message in the logo field's error state. Never send the SVG itself (presign rejects it). An e2e journey picks an SVG logo and sees the processed WebP variants; then EXP-010 goes back on the spec's `Delivered:` line.

### Task 5: Admin mobile (EXP-050..EXP-053, EXP-085 mobile)

Files: `src/features/experience/components/admin/{mobile-experience-list.tsx,mobile-actions-sheet.tsx,mobile-experience-editor.tsx,mobile-gallery.tsx,*.figma.ts}`, the same routes rendering the mobile layout below `lg` (OD-54), `e2e/admin/experience-mobile.spec.ts` (390x844).

Figma, strict + visual each (Light; strict Dark): `108:5117`, `108:5227`, `109:4940` (status, Basics, Summary, MobileActionBar), `2062:13710` (gallery card, items, drop placeholder). Assertions: 44px targets, no horizontal overflow, long-press and keyboard reorder, the sheet's rules, axe.

### Task 6: Public site, lightbox, SEO (EXP-060..EXP-079 public, EXP-086, EXP-087)

Files: `src/features/experience/components/public/{experience-section.tsx,experience-timeline.tsx,experience-item.tsx (client island for the card toggle),experience-page-header.tsx,experience-detail.tsx,detail-gallery.tsx,gallery-carousel.tsx,lightbox.tsx (client, nuqs),next-role-card.tsx,*.figma.ts}`, `src/app/(site)/page.tsx` (render at the layout position, navbar link), `src/app/(site)/experience/{page.tsx,loading.tsx,opengraph-image.tsx}`, `src/app/(site)/experience/[slug]/{page.tsx,opengraph-image.tsx}`, `nuqs` adapter in the site layout (client boundary only), `scripts/check-prod-routes.mjs` entries, `e2e/experience/{section,list,detail,lightbox}.spec.ts`.

Figma, strict + visual at 1920, 1440, 768 and 390 (Light; strict Dark and one non-green accent): home header + content (`54:3711`/`54:3713`, `2019:1881`/`2019:1884`, `65:3527`/`65:3530`, `65:1631`/`65:1634`), list (`69:587`, `2019:2664`, `73:1627`, `69:1324`, clipped above the footer), detail (`62:776`, `2062:6243`, `2062:6559`, `2062:6941`, clipped above the footer), lightbox `2062:13849` (1440), loading `56:358`.

Assertions: the `/experience/<old>` 308 (EXP-007) is sent with `Cache-Control: no-store`, like the API redirect (a later publish may take the old slug back); `?photo=` open, browse, Back closes, invalid values ignored; focus trap and return; static prerender and tagged reads; publish then fetch the three public URLs (no redeploy); visibility and 404 rules; metadata, OG and sitemap; axe at 1440 and 390 in Light and Dark. Finish with `pnpm verify`, set both specs' `Delivered:` lines to the ids actually proven, and update `docs/architecture.md` (rich text, image pipeline, nuqs).
