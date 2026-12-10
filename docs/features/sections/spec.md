# Sections and layout: spec

Feature code `SEC`. Source: design spec (homepage sections), master plan Phase 3.

**Status: in progress**

**Delivered: SEC-001..SEC-004, SEC-010..SEC-015, SEC-020..SEC-025, SEC-030..SEC-032, SEC-035..SEC-038, SEC-046**

- Phase 3 delivered: `homepage_layout` schema, cached queries, `/api/admin/sections`, desktop `/admin/sections` and mobile `/admin/site` layout editor.
- Remaining: `SEC-040..SEC-041` (public homepage consumption in the home slice).

Figma (file `bzm1eqfWbHOL4v1d5t1ezK`): Admin v2 Sections & layout `91:1178`, Mobile Site `109:5316` (HOMEPAGE SECTIONS list), Switch, Nav Item `85:679`, States & feedback `101:4462`. Owner questions: OD-75..OD-77.

Scope: which homepage sections are visible and in what order. Section content is edited in each content slice. The public homepage reads the layout in the home slice (SEC-040..).

## Section types

- **SEC-001** The section types are a fixed list in code: `experience`, `github`, `projects`, `stack`, `education`, `blog`, `testimonials`, `contact` (OD-75 (b): Testimonials added by TST-025; Let's Talk as `contact` by MSG-040). No type can be added or deleted from the admin.
- **SEC-002** Hero is not a stored section: it is always first and always shown; the admin shows it as a locked row ("Always shown", lock icon, no drag handle, no switch).
- **SEC-003** Default layout (seed and missing row): the rows of the 1920 home `Home — Desktop 1920` `2062:5743` top to bottom: Experience, Projects, Testimonials, GitHub, Tech stack, Education, Blog, Let's Talk, all visible (OD-277; Testimonials right after Projects, OD-229; Let's Talk last, MSG-041). The 768 home `65:2569` draws the same rows (read from the node index), and OD-229 records Testimonials between Projects and GitHub at 1440 and 390 too; the admin lists `91:1178` and `109:5316` draw other orders and are reference only (OD-75).
- **SEC-004** A stored layout that lacks a type (one saved before that type existed) reads it appended at the end, visible, in the default order (SEC-003), through `normalizeSections`; no data migration. Saving writes the completed layout.

## Desktop screen (`91:1178`, 1440)

- **SEC-010** Page header "Sections & layout" / "Choose which sections appear on your homepage and in what order. Changes save automatically.", the save status "Saved automatically · <relative time>" (check icon) and "Preview homepage" (eye icon, outline) that opens `/` in a new tab (OD-77).
- **SEC-011** List card: header row (instruction text / "Visible"), rows numbered `01..` (mono): drag handle, icon tile, name, one-line summary, Switch, "Edit →" link. Row icons and names as drawn (Hero user, Experience briefcase, GitHub github, Projects code-folder, Tech stack code, Education graduation cap, Blog note, Testimonials user, Let's Talk mail-01). Strict and visual layers Light, Dark and one non-green accent.
- **SEC-012** Row summaries ("3 roles · 1 current", "Synced from @… · 2 hours ago", "14 tools · 3 missing logos" in the error colour) are provided by the content slices; Phase 3 renders no summary line for a type whose feature is not built (OD-77).
- **SEC-013** "Edit →" links to the section's admin route (placeholder until its slice, ADM-012): Experience `/admin/experience`, GitHub `/admin/settings` (OD-77), Projects `/admin/projects`, Tech stack `/admin/stack`, Education `/admin/education`, Blog `/admin/blog`, Testimonials `/admin/testimonials`, Let's Talk `/admin/settings#contact`; Hero to `/admin/profile`.
- **SEC-014** Side panel "How your homepage reads" / "Top to bottom, as visitors scroll. Updates while you drag.": a mini page with numbered rows in the current order (hidden sections are not listed), the row being moved highlighted with the "Moving" tag, and the last line "Footer · menu lists visible sections only". It updates live during a drag.
- **SEC-015** Info note under the panel (18px alert icon, `success-subtle` fill, 1px `success-border`, Caption `brand-foreground`): "Hidden sections are also removed from the footer menu, so visitors never land on an empty page."

## Toggle and reorder

- **SEC-020** Switching a row off hides that section (and its footer and navbar menu links) on the public site; switching on shows it. The change saves immediately (no save button).
- **SEC-021** Drag and drop by the handle reorders rows; the dragged row lifts (Shadow/lg, white card inset 13 in the list, 6px above the slot) over the drop slot (702x60, 1.5px dashed `success` on `success-subtle`, "Drop here · <name> moves to position N"), as drawn (`91:1409`, `121:910`); drop saves the new order.
- **SEC-022** Keyboard reorder: focus a handle, Space picks the row up, ↑/↓ move it, Space drops, Esc cancels and restores the order. While moving, the list header reads "Moving “<name>” — drag, or use ↑ ↓ then Space to drop · Esc cancels" and a polite live region announces the new position ("Projects, position 4 of 6").
- **SEC-023** Every change (toggle, drop) sends the whole layout with the current `version` (SEC-036); the status shows "Saving…" then "Saved automatically · just now"; changes within 500 ms are coalesced into one request.
- **SEC-024** Save failure (network, 500): the UI reverts to the last saved layout and shows the error toast "Couldn't save changes" with Retry (`101:4462`). 409 `version_conflict`: the latest layout is reloaded and an error toast explains it (copy OD-60). 401: ADM-007.
- **SEC-025** Hidden rows keep their position; a hidden section can be reordered.

## Mobile (`109:5316`, 390)

- **SEC-030** The mobile Site tab shows the HOMEPAGE SECTIONS list with "Saved automatically" (green), the locked Hero row ("Always shown") and one row per type with drag handle, icon, name and Switch (no number, no summary, no Edit). Toggle and reorder behave as SEC-020..SEC-025 (touch drag on the handle; keyboard as SEC-022).
- **SEC-031** Figma's mobile list order and set differ from desktop (OD-75); the mobile list always shows the same stored layout as desktop.
- **SEC-032** Touch targets of handle and switch are at least 44x44 (ADM-024).

## Access, cache and public read

- **SEC-035** `GET /api/admin/sections` and `PUT /api/admin/sections` require the owner (401 otherwise) and the PUT is origin-checked (AUTH-009).
- **SEC-036** `PUT` validates with Zod: `sections` lists every fixed type exactly once (no unknown, no duplicate, no missing), each `{ type, visible }`; `version` required; stale version → 409 `version_conflict`, nothing changes; success increments `version`.
- **SEC-037** A successful PUT revalidates the `homepage-layout` cache tag before responding (PLT-015 pattern, `commitAndRevalidate`); a test reads `getHomepageLayout()` after the save and sees the new order.
- **SEC-038** `getHomepageLayout()` is a cached server read tagged `homepage-layout`; when the row is missing it returns the default (SEC-003) and never throws.

## Public site (home slice, later)

- **SEC-040** The homepage renders Hero, then the visible sections in layout order; the sticky navbar, mobile menu and footer menu list only visible sections in the same order (OD-41 labels).
- **SEC-041** A visible section whose feature has no published content is skipped on the public site (no empty section, no menu link).

## Loading, a11y, themes

- **SEC-045** Loading: skeleton rows in the list and panel; no spinner.
- **SEC-046** Switches have accessible names ("Show Experience on the homepage"), handles are buttons named "Reorder Experience", the list is an ordered list; axe clean in Light and Dark; reduced motion disables the lift animation.

## Data model and API additions (for the plan writer)

- Table `homepage_layout` (single row, `id = 1` check like `site_settings`): `sections jsonb not null` (ordered array of `{ type, visible, title?, intro? }`), `version integer not null default 1`, `updated_at`. One row keeps reorder atomic and gives one optimistic `version` for the whole layout. `title`/`intro` are optional per-section overrides with no UI until OD-76 is answered (not validated beyond max lengths 80/200).
- `src/features/sections`: `sectionTypes` constant, Zod schema, `getHomepageLayout()` (cached, tag `homepage-layout`), `updateHomepageLayout()` (version check, `commitAndRevalidate([cacheTags.homepageLayout])`), Hono router `GET`/`PUT /api/admin/sections` with `requireOwner`.
- `cacheTags.homepageLayout = "homepage-layout"` in `src/server/cache/tags.ts`.
- Seed: default row (SEC-003). Migration adds the table.
- Section summary registry (SEC-012) for content slices: `registerSectionSummary(type, () => Promise<{ text, tone? }>)`.
- No public JSON route: the public site reads `getHomepageLayout()` on the server.
