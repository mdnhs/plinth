# Admin shell and Overview: spec

Feature code `ADM`. Source: design spec sections 8, 8b, 17b; master plan Phase 3. Overview is part of this spec (ADM-040..).

**Status: done**

Figma (file `bzm1eqfWbHOL4v1d5t1ezK`): Admin / Sidebar `89:893`, Admin / Topbar `89:1060`, Admin / Save Bar `87:837`, Admin / Nav Item `85:679`, Admin / Mobile App Bar `107:4776`, Admin / Mobile Tab Bar `107:4909`, Admin / Mobile Action Bar `107:4960`, Admin v2 Shell (template) `90:817`, UX decisions `102:4977`, States & feedback `101:4462`, Overview `2062:7232`, Mobile Overview `2062:12568`, Mobile Content `2062:12638` (tab target only), "Leave without saving?" Dialog `100:5374` (instance inside `100:5184`).

Out of scope (later slices): the Profile, Experience, Projects, Education, Tech stack, Blog and Messages screens, Contact form and Backup & maintenance settings. Their sidebar and tab-bar entries exist; their routes render the shell template (ADM-012).

Owner questions: OD-49..OD-60 and OD-71 in `docs/figma-issues.md` (named in the cases).

## Routes, layout and access

- **ADM-001** The admin is a separate `(admin)` route group with its own root layout (`<html>`/`<body>` from `src/app/_root/document.ts`), as `docs/architecture.md` ("Route groups") prescribes. It is request-bound (`instant = false`) and never shares a layout with `(site)`, so the public static shell (SET-010) is unchanged (the prod-route check still passes).
- **ADM-002** Admin theme: the layout renders `<html class="dark?" data-accent>` on the server from `getAdminTheme()`: the `plinth-mode`/`plinth-accent` cookies when present (allow-list parsing as `getRequestTheme`, SET-011), otherwise the saved site theme (`getSiteSettings`, `system` handled by the existing head script). No flash, no hydration mismatch. Cookies never reach public routes (SET-011 test still passes). Admin theme control UI: OD-71.
- **ADM-003** Routes: `/admin` (Overview), `/admin/sections`, `/admin/seo`, `/admin/settings`, `/admin/content` (mobile Content tab target, ADM-033), the placeholder routes of ADM-012, `/admin/sign-in` and `/admin/sign-in/code` (AUTH-020..). Every admin page sets `robots: { index: false, follow: false }` metadata in addition to the `X-Robots-Tag` header (SEO-008) and `/admin` being disallowed in robots.txt (SEO-004).
- **ADM-004** Signed-out access: every shell route checks the session on the server (Better Auth `getSession` with the request headers) before rendering anything; without a session it redirects (307) to `/admin/sign-in?next=<path>`. `next` is accepted only when it is a same-origin path starting with `/admin/` or equal to `/admin` (no `//`, no scheme, no backslash); anything else falls back to `/admin`.
- **ADM-005** Two-step pending: a request with a pending two-factor challenge (Better Auth two-factor cookie present, no session) to a shell route redirects to `/admin/sign-in/code?next=...`; `/admin/sign-in/code` without a pending challenge redirects to `/admin/sign-in`.
- **ADM-006** Signed-in access to `/admin/sign-in` or `/admin/sign-in/code` redirects to `next` (validated as ADM-004) or `/admin`.
- **ADM-007** Session expiry while in the admin: any admin API response with 401 `unauthorized` (expired or revoked session) sends the client to `/admin/sign-in?next=<current path>&reason=expired` (AUTH-028). Unsaved edits are not kept (OD-57).
- **ADM-008** Admin page data is read on the server through feature services exported from each feature's `index.ts`; mutations go through the Hono `/api/admin/*` routes (all `requireOwner`, AUTH-007). No admin page renders owner data for a request without a session (test: fetching `/admin` without cookies returns the redirect, and the HTML contains no settings values).

## Desktop shell (1440)

- **ADM-010** Layout matches template `90:817`: Sidebar 256 wide, full height, sticky; Topbar 64 high; content area with page header (page title in Heading/Admin Page, one-line description, optional primary action on the right) and the page body. Strict and visual layers at 1440x900, Light, Dark and one non-green accent.
- **ADM-011** Sidebar (`89:893`): header (avatar, name, "Portfolio admin"; source OD-52), Overview item, groups CONTENT (Profile & hero, Experience, Projects, Education, Tech stack, Blog), INBOX (Messages), SITE (Sections & layout, SEO, Settings); footer with the site status card ("Site is live", host of `NEXT_PUBLIC_SITE_URL`, opens the public site in a new tab; OD-51) and Sign out (AUTH-029). Labels and order are fixed UI copy, not settings.
- **ADM-012** Items whose slice is not built yet (Profile & hero, Experience, Projects, Education, Tech stack, Blog, Messages) link to routes that render the shell template `90:817`: breadcrumb, the item's name as page title, no description, no primary action, the dashed empty body. No counts and no unread badge are shown for them (OD-50).
- **ADM-013** Nav Item (`85:679`): Default, Hover (`surface-subtle` fill, `foreground` label) and Active (`brand-subtle` fill, SemiBold label, 3x18 `accent-600` bar at the left). Active = the current route or its child route; the link carries `aria-current="page"`. Neutral total count (12px, `muted-foreground`) or unread badge (`success-strong` pill); counts render only when a feature provides one (ADM-012).
- **ADM-014** Topbar (`89:1060`): breadcrumb "Section / Page" (Section in `muted-foreground`, Page 13 Medium `foreground`; Overview shows "Admin / Overview"), global search field "Search or jump to…" 300 wide (behaviour OD-49), "View site" outline button with arrow-up-right that opens `NEXT_PUBLIC_SITE_URL` in a new tab (`rel="noopener"`).
- **ADM-015** The content area scrolls; the sidebar and topbar stay in place (sidebar sticky full height, topbar sticky at the top of the main column, z-40 per the layering rule in the component guide).
- **ADM-018** Collapsible sidebar (owner request, OD-123; Figma `89:893` and `89:1060` draw no collapsed state): at `lg` and up a borderless ghost hamburger button (owner ruling: no border, transparent at rest, `surface-subtle` on hover, accent focus glow + 1px `ring` outline and the forced-colors outline; 20px `menu-01` in a 44x44 target; `aria-controls` the sidebar, `aria-expanded`, named "Collapse sidebar" / "Expand sidebar") is the first control of the topbar, before the breadcrumb. Collapsed, the sidebar is a 64px (`space-16`) icon rail: avatar centred; every nav item 40x36 with its icon centred, the active fill and 3x18 bar kept, `aria-current` kept, and a Tooltip on the right with the item's name; names, group headings and counts are visually hidden but stay in the accessibility tree (unread shows as a dot); the site status becomes a 40x40 tile with its live dot (Tooltip "Site is live"); Sign out stays an icon item. The topbar and content take the freed width. The width animates (200 ms, `ease-out`; 0 s under reduced motion). Expanded is the Figma sidebar unchanged; the only expanded difference from `89:1060` is the hamburger (the breadcrumb starts 56px later). Below `lg` the mobile shell is unchanged (no hamburger). No keyboard shortcut.
- **ADM-019** The choice persists in the `plinth-admin-sidebar` cookie (`collapsed` / `expanded`, `path=/admin`, one year, `SameSite=Lax`, `Secure` on https), written by the toggle and read by the server shell layout, so a reload or a new tab paints the chosen width with no flash. Any other value means expanded. It is a per-browser UI preference, not a database setting.

## Mobile shell (390)

- **ADM-020** Below the admin breakpoint (OD-54; default `lg`, 1024px) the sidebar and topbar are replaced by the Mobile App Bar and Mobile Tab Bar; strict and visual layers at 390x844 for Overview, Site and Content, Light, Dark and one non-green accent.
- **ADM-021** Mobile App Bar (`107:4776`), root variant: large page title (Overview, Content, Site), search icon button (same behaviour as ADM-014 search, OD-49) and the owner avatar button (OD-55). Detail variant (back chevron, centred title, "⋯"): used by the desktop-only screens at 390 (ADM-034); the "⋯" button is not rendered until a menu is drawn (OD-55).
- **ADM-022** Mobile Tab Bar (`107:4909`): Overview `/admin`, Content `/admin/content`, Inbox `/admin/messages` (placeholder, ADM-012), Site `/admin/site`. Active tab: `brand-muted` pill behind the 22px icon, Bold label; others Medium `muted-foreground`. `aria-current="page"` on the active tab. The Inbox badge shows only when the Messages feature provides an unread count (OD-50). Fixed at the bottom with the safe-area inset (component guide, "Safe area").
- **ADM-023** Mobile Action Bar (`107:4960`): Dirty ("Unsaved changes · N fields", Save draft outline, Publish primary) and Saved ("All changes saved · <time>", Save draft disabled, Publish). Built and shown in the dev gallery; no Phase 3 screen uses it (the editors are later slices).
- **ADM-024** Touch targets are at least 44x44 (UX decisions `102:4977`); minimum text 13px except the drawn 11/12px labels (badges, counts, eyebrows).

## Mobile screens in scope

- **ADM-030** Mobile Overview (`2062:12568`): see ADM-050.
- **ADM-031** Mobile Site (`109:5316`, route `/admin/site`, below the breakpoint only; at desktop widths it redirects to `/admin/sections`): site status card (as ADM-011), HOMEPAGE SECTIONS list with "Saved automatically" (behaviour SEC-030..), SETTINGS rows "SEO & sharing", "Contact form", "Account & security" linking to `/admin/settings#seo`, `#contact` and `#account` (OD-56).
- **ADM-032** The "Contact form" row links to a settings section that is out of scope: until the Contact form slice it scrolls to nothing and is not rendered (OD-56).
- **ADM-033** Mobile Content (`2062:12638`) is only the Content tab target in Phase 3: root app bar "Content", tab bar with Content active, empty body (no rows, no "New" button); its rows come with the content slices.
- **ADM-034** Desktop-only screens below the breakpoint (`/admin/sections`, `/admin/seo`, `/admin/settings`): detail app bar with back to `/admin/site` and the page title, tab bar with Site active, single-column body. No Figma node exists for them (OD-56); layout tests check no horizontal scroll and 44px targets only.

## Save bar and unsaved changes

- **ADM-035** Save Bar (`87:837`): three states Dirty ("Unsaved changes · N fields edited", Discard ghost, Save draft outline, Publish primary), Saving (refresh icon "Saving…", all three buttons disabled at 50%, Publish reads "Publishing…"), Saved ("All changes saved · Draft · <relative time>", Discard and Save draft disabled, Publish enabled). Floating, 760 wide, Shadow/md, centred at the bottom of the content column. Built and shown in the dev gallery; first used by the editor slices.
- **ADM-036** Unsaved-changes store (Zustand, `src/features/admin-shell`): forms register `{ id, dirtyCount }`; the shell reads whether any form is dirty. Settings cards (SET-020..) and later editors use it.
- **ADM-037** While any form is dirty, in-app navigation (sidebar, tab bar, breadcrumb, View site is exempt as it opens a new tab) opens the Dialog "Leave without saving?" (`100:5374`): amber alert icon, body with the number of changed fields, "Keep editing" (outline, closes, focus returns to the trigger) and "Discard changes" (destructive, resets the forms and navigates). Copy for non-entity pages: OD-58.
- **ADM-038** While any form is dirty, reload or tab close triggers the browser's native `beforeunload` prompt (its text cannot be customised). Browser back/forward is not intercepted (App Router cannot cancel it reliably); documented limitation (OD-58).

## Overview (desktop, `2062:7232`)

- **ADM-040** Header: greeting "Good <morning|afternoon|evening>, <first name>" (time of day and name source: OD-53) and "Here's what needs your attention on your portfolio today."; actions "Copy portfolio link" (outline, copies `NEXT_PUBLIC_SITE_URL`, success toast, OD-60) and "New project" (primary, links to the Projects placeholder route).
- **ADM-041** Four Stat Cards (DSN Stat Card): Unread messages (inbox icon), Published items (checkmark), Drafts (pencil), Profile completeness (user). Values come from an overview registry (`registerOverviewSource`, like the sitemap registry, SEO-003) that content slices fill; Phase 3 has no sources.
- **ADM-042** Zero state (Phase 3, no content features): Unread messages `0`, Published items `0`, Drafts `0`, each without a hint line; Profile completeness `0%` with hint "N things left to finish" where N is the number of checklist rules (ADM-044). No sample numbers are rendered (OD-59 for the zero copy).
- **ADM-043** "Needs your attention" card (header with "N items"): rows with an icon tile, title, one-line detail and one action button (Reply, Continue, Upload in Figma). Rows come from registered sources; with none the card shows "0 items" and an empty row (copy OD-59).
- **ADM-044** "Profile completeness" card: percentage, progress bar (`accent-500` on `muted`), checklist (done items checked and struck through, open items with an empty circle). The rule list is drawn in Figma (photo & bio, 3 experiences, 4 published projects, resume PDF, logos for every tech, 2 testimonials, first blog post pinned); rules are registered by the slices that own the data, so Phase 3 renders no rules and 0% (OD-59).
- **ADM-045** "Recent activity" card with "View all": rows icon, "You <verb> <subject>" (bold subject), relative time. Needs an activity log (OD-59); Phase 3 empty state copy OD-59; "View all" is not rendered while no activity page exists.
- **ADM-046** "Quick actions" 2x2 tiles: Add experience, New project, Write a post, Edit hero, each linking to its placeholder route (ADM-012).
- **ADM-047** Loading: the page streams with skeleton rows (States & feedback "LOADING" pattern) in each card, never a centred spinner; a failed source renders its card with an error row and Retry (copy OD-60).

## Overview (mobile, `2062:12568`)

- **ADM-050** Greeting "Good evening, Alex" plus a summary line ("2 messages and 1 draft need you." in Figma; zero copy OD-59); three compact cards Unread, Draft, Complete (same values as ADM-041/042); NEEDS YOUR ATTENTION list (rows with arrow, same sources as ADM-043); QUICK ADD tiles Experience, Project, Post (placeholder routes).

## Feedback, states and toasts

- **ADM-060** `<Toaster />` and `TooltipProvider` are mounted once in the admin root layout (component guide hand-off notes). Toasts: bottom-right, 5 s, Success with an action ("View"), Error with "Retry", Info with "Open", always Undo for destructive actions (`101:4462`); mobile full width at the bottom (OD-18 default).
- **ADM-061** Empty states use the DSN EmptyState (icon tile, title, one-line explanation, one action) as drawn in `101:4462`.
- **ADM-062** Loading uses skeleton rows that keep the layout steady; no spinner in the middle of a page.
- **ADM-063** Validation pattern (all admin forms): check on blur, red border and an alert-circle message under the field, a summary banner "N fields need attention before you can save." and focus/scroll to the first error on save.
- **ADM-064** Offline: when the browser reports offline, the amber banner "You're offline. …" (`101:4648`) shows at the top of the content area and save buttons are disabled; Phase 3 keeps no local edit queue (OD-57).
- **ADM-065** API errors: 400 `validation_failed` maps `issues[].path` to field errors (ADM-063); 409 `version_conflict` shows an error toast (copy OD-60) and keeps the user's input; 429 `rate_limited` shows an error toast with the wait from `retry-after`; 500/network shows "Couldn't save changes / Check your connection and try again." with Retry.

## Keyboard and accessibility

- **ADM-070** Skip link (`64:1498`) "Skip to content" is the first focusable element and moves focus to `<main>`.
- **ADM-071** Landmarks: sidebar `<nav aria-label="Admin">` with group headings, topbar `<header>`, `<main>`; mobile tab bar `<nav aria-label="Admin sections">`. Unread badges have an accessible name ("Messages, 2 unread"); counts are announced ("Experience, 3").
- **ADM-072** All controls reachable by Tab in visual order, visible focus (`ring-focus`, forced-colors outline), Esc closes dialogs, sheets and the search; Ctrl+K / Cmd+K focuses the global search (only once OD-49 is decided).
- **ADM-073** axe clean on every Phase 3 admin page in Light and Dark; reduced motion respected; text contrast per DSN tokens.

## Data model and API additions (for the plan writer)

- `src/features/admin-shell`: shell components (Sidebar, Topbar, NavItem, SaveBar, MobileAppBar, MobileTabBar, MobileActionBar), unsaved-changes Zustand store, `getAdminTheme()` (cookie override, else saved theme), the redirect helper with `next` validation, a shared client fetcher that maps API errors (ADM-065) and 401 (ADM-007).
- Overview registry `registerOverviewSource({ stats?, attention?, checklist? })` in `src/features/admin-shell` (or `src/server`), mirroring the sitemap registry; `shared` must not import features, so features register into it.
- Activity log (OD-59): proposed table `admin_activity` (`id`, `kind`, `subject`, `href`, `created_at`), written by features on publish/reorder/update; not built until the owner confirms.
- No new `/api/admin/*` routes for Overview: the page reads on the server. Counts for the sidebar come from the same registry.
- Dev gallery entries for SaveBar (3 states), MobileActionBar (2 states), NavItem (3 states), MobileAppBar (2 variants), MobileTabBar (4 active states).
