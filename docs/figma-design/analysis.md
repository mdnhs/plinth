# Plinth — Figma File Analysis

Source: Figma file `bzm1eqfWbHOL4v1d5t1ezK` ("Plinth"), analyzed via the Figma MCP.

**Scope of this analysis:** page and frame structure of all 19 pages, plus a screenshot of Foundations. Variable values (hex codes, font sizes, spacing numbers) were **not** extracted, and the inner layout of individual screens was not inspected.

## Overview

Plinth is a Figma UI kit for a developer portfolio website plus its own CMS admin panel (v1.0, released 24 Nov 2026).

- 48 site screens, 34 admin screens, 290+ components, 10 themes
- 4 breakpoints: 1920, 1440, 768, 390
- Light and Dark modes, 5 accent themes, 64 selectable cover backgrounds
- Clickable prototype
- Tokens based on shadcn/ui

## Pages

| Page | Contents |
|---|---|
| Cover, Getting started, License & credits, Changelog | Documentation. A "make it yours in ~15 minutes" guide, breakpoint rules, support notes |
| 01 · Foundations | Colors, typography, spacing, radius, elevation, icons, do's & don'ts, themes |
| 02 · Themes | Dark mode (Home 1920 and 390, Admin) and mobile Home in Green, Blue, Violet, Orange, Rose accents |
| 03 · Components | All site components (see below) |
| 04 · Desktop 1920 | 12 pages: Home, About, Contact, Experience list and detail, Project list and detail, Blog list and post, Privacy Policy, Terms, 404 |
| 05 · Desktop 1440, 06 · Tablet 768, 07 · Mobile 390 | The same 12 pages at each size. 1440 is the size most teams design at |
| 08 · States & flows | Hover/dimmed cards, "Let's Talk" form steps, loading, empty, error, edge cases, rich text, navigation on scroll, gallery lightbox |
| 09 · Admin panel | CMS screens (see below) |
| 10 · Marketing slides | 13 slides (1600×1200) built from live components |
| 11 · Pattern | 40 flowing band patterns (1200×800), e.g. Sunset, Ocean, Forest |

## Design system (Foundations)

- **Fonts:** Bricolage Grotesque (display and headings), Manrope (body and labels), Geist Mono (mono and eyebrow).
- **Type scale:** 40+ text styles — Display (404, Wordmark, Email, Initials), H1–H4, Admin Page heading, Body, Label, Caption, Mono.
- **Color tokens:** `background`, `foreground`, `card`, `primary`, `secondary`, `accent`, `muted`, `muted-foreground`, `foreground-secondary`, `border`, `input`, `border-strong`, `surface-subtle`, `ring`, `overlay`, `app-background`.
- **Accent:** Signal green, ramp 50–950 (vibrant fills use 400–500, text uses 800). Also `brand`, `success`, `warning`, `destructive` families and 5 GitHub-heatmap colors (`chart/heat-0` … `heat-4`).
- **Spacing:** `space/0-5` through `space/20`. Separate Radius and Elevation pages.
- **Icons:** Hugeicons stroke-rounded, 1.5 px stroke, 40+ icons.
- **Theming:** collection "shadcn/ui" with Light/Dark modes, and a separate "Accent" collection with 5 modes (Green, Blue, Violet, Orange, Rose). Brand, ring, focus, cover backgrounds, heatmap and brand tints follow the accent. Success stays green on purpose.

## Components (03 · Components)

- **Navigation:** Nav Link, Text Link, Section Header, Hatch Divider, Sticky Navbar (desktop and mobile, with section tabs), Back to Top.
- **Actions:** Button (Primary, Outline, Ghost, Destructive × Default/Hover/Focus/Pressed/Disabled), Icon Button (3 sizes), Toast.
- **Content cards:** Experience Card (Open/Closed), Project Card (Default/Hover/Dimmed), Blog Post Row.
- **Forms:** Input (Default/Focus/Error/Error focus/Disabled), Textarea, Search Field, Chip, Switch, Checkbox, Radio, Segmented Control.
- **Overlays and feedback:** Toast (Success/Error/Info), Dialog, Dropdown Menu, Menu Item, Tooltip, Bottom Sheet, Empty State, Skeleton Row.
- **Data display:** Status Badge (Published/Draft/Hidden/New), Count Badge, Stat Card, Tab, Avatar (image and initials, 4 sizes).
- **Cover backgrounds (React Bits):** 64 in 6 groups — Lines & Waves, Light & Rays, Particles & Dots, Grids & Tiles, Liquid & Color, Retro & Glitch.

## Admin panel (CMS)

- **App shell:** 256 px sidebar, topbar, save bar, nav item, gallery item; mobile app bar, tab bar, action bar.
- **Auth:** sign in and 2-step code.
- **Overview and site:** Overview, Sections & layout, Settings.
- **Profile and experience:** Profile & hero, Experience, Edit experience, "Leave without saving" dialog, cover background picker.
- **Projects, education, tech:** list screens for each, plus Edit project.
- **Blog:** list and Write post.
- **Inbox:** Messages, confirm delete, deleted toast.
- **States and feedback:** one dedicated page. A "UX decisions" documentation frame also exists.
- **Mobile admin (390):** Overview, Content, Create sheet, Experience, Edit experience (with gallery), Projects, Messages, Message detail, Site, Cover background.

## Layout and content notes

- Content column max 896 px (max-w-4xl). 32 px inner padding at 1920, 1440 and 768; 20 px at 390.
- Mobile: sticky bar with a right-side sheet menu. Admin: 1440 desktop with 256 px sidebar, 390 mobile with tab bar.
- Site features: experience and project galleries with lightbox, scroll progress, GitHub heatmap, step-by-step "Let's Talk" contact form.
- Demo content uses the name "Alex Rivera" (navbars use "Alex R.").

## Token values (extracted from the Foundations frames)

Collection "shadcn/ui", **Light mode** values (use the semantic name in code, e.g. `var(--token)`). The second figure is the contrast ratio on white. **Dark mode values and the other four accent ramps (Blue, Violet, Orange, Rose) were not extracted yet.**

### Base

| Token | Hex | Use |
|---|---|---|
| background | `#FFFFFF` | Page background |
| foreground | `#09090B` | Primary text and icons |
| card | `#FFFFFF` | Card surfaces |
| primary | `#18181B` | Primary buttons and strong fills |
| primary-foreground | `#FAFAFA` | Text/icons on primary |
| secondary | `#F4F4F5` | Secondary button fill |
| accent | `#F4F4F5` | Hover fill for ghost elements |
| muted | `#F4F4F5` | Inactive pills, skeletons |
| muted-foreground | `#63636B` | Hints, dates, counters, placeholders |
| foreground-secondary | `#52525B` | Descriptions, bios, summaries, table text |

### Borders and surfaces

| Token | Hex | Use |
|---|---|---|
| border | `#E4E4E7` | Default 1px borders and dividers |
| input | `#8A8A94` | Borders of interactive fields (3.4:1, meets WCAG 1.4.11) |
| border-strong | `#D4D4D8` | Dashed drop zones, unchecked controls, handles |
| surface-subtle | `#FAFAFA` | Table heads, hover rows, footers |
| ring | `#16A34A` | Focus ring (2–3 px), = accent/600 |
| overlay | `#18181B` | Scrim behind dialogs/sheets, 40–45% layer opacity |
| app-background | `#EFEFF1` | Admin canvas behind white cards |

### Accent: Signal green

Vibrant fills use 400–500; text uses 800.

| Step | Hex | Step | Hex |
|---|---|---|---|
| 50 | `#F0FDF4` | 600 | `#16A34A` |
| 100 | `#DCFCE7` | 700 | `#15803D` |
| 200 | `#BBF7D0` | 800 | `#166534` |
| 300 | `#86EFAC` | 900 | `#14532D` |
| 400 | `#4ADE80` | 950 | `#052E16` |
| 500 (brand) | `#22C55E` | | |

### Brand and status

| Token | Hex | Alias / use |
|---|---|---|
| brand | `#22C55E` | accent/500. Fills only, never small text |
| brand-foreground | `#166534` | accent/800. Brand green for text |
| success | `#22C55E` | accent/500 |
| success-foreground | `#166534` | accent/800 |
| success-subtle | `#DCFCE7` | accent/100 |
| success-border | `#BBF7D0` | accent/200 |
| success-strong | `#15803D` | accent/700. Solid green behind white text |
| warning | `#F59E0B` | Warning dot/icon |
| warning-foreground | `#B45309` | Text/icons on warning-subtle |
| warning-subtle | `#FEF3C7` | Soft warning background |
| warning-border | `#FDE68A` | Border for warning-subtle |
| destructive | `#DC2626` | Destructive actions and error text |
| destructive-subtle | `#FEF2F2` | Soft error background |
| destructive-muted | `#FEE2E2` | Error icon container |
| destructive-border | `#FECACA` | Border for destructive-subtle, danger zones |
| destructive-strong | `#B91C1C` | Error text on destructive tints |
| tint-blue | `#DBEAFE` | Messages inbox Avatar fill (`116:5621`, a literal; OD-256). Dark `#062042` PROPOSED (tokens-extra.md) |

Spacing frames also reference `brand-muted` (`#DCFCE7`) and `brand-border` (`#BBF7D0`).

### GitHub heatmap

| Token | Hex | Meaning |
|---|---|---|
| chart/heat-0 | `#F4F4F5` | No contributions |
| chart/heat-1 | `#86EFAC` | 1–3 |
| chart/heat-2 | `#4ADE80` | 4–6 |
| chart/heat-3 | `#22C55E` | 7–9 |
| chart/heat-4 | `#15803D` | 10+ |

### Typography (size / line-height, letter-spacing)

**Bricolage Grotesque**

| Style | Weight | Size / line-height | Letter-spacing |
|---|---|---|---|
| Display/404/Desktop | Bold | 220 / 88% | -4.4 px |
| Display/404/Tablet | Bold | 200 / 88% | -4 px |
| Display/404/Mobile | Bold | 140 / 88% | -2.8 px |
| Display/Wordmark/Desktop | Bold | 169 / 88% | -3.38 px |
| Display/Wordmark/Tablet | Bold | 160 / 88% | -3.2 px |
| Display/Wordmark/Mobile | Bold | 77 / 88% | -1.54 px |
| Display/Email/Desktop | Bold | 58 / auto | -1.74 px |
| Display/Email/Tablet | Bold | 44 / auto | -1.32 px |
| Display/Email/Mobile | Bold | 26 / auto | -0.78 px |
| Display/Initials L, M, S | Bold | 16, 14, 12 / 100% | 0 |
| Heading/H1 | Bold | 40 / auto | -0.8 px |
| Heading/H2 | Bold | 30 / auto | 0 |
| Heading/Admin Page | SemiBold | 24 / 32 px | -0.24 px |
| Heading/H3 | SemiBold | 20 / auto | 0 |
| Heading/H4 | SemiBold | 16 / auto | 0 |

All Bricolage text uses `font-variation-settings: "opsz" 14, "wdth" 100`.

**Manrope**

| Style | Weight | Size / line-height | Notes |
|---|---|---|---|
| Body/Large | Regular | 17 / 28 px | |
| Body/Default | Regular | 15 / 24 px | |
| Body/Small | Regular | 14 / 22 px | |
| Label/Default | Medium | 15 / auto | |
| Label/Strong | SemiBold | 14 / auto | |
| Label/Nav | Medium | 14 / 20 px | |
| Label/Small | Medium | 13 / auto | |
| Label/XSmall | Medium | 12 / auto | |
| Label/Badge | Bold | 12 / 16 px | |
| Label/Group | SemiBold | 11 / 16 px | uppercase, +0.66 px tracking |
| Label/Badge Small | Bold | 11 / 14 px | |
| Caption | Regular (label says Regular, sample renders Medium) | 12 / auto | |
| Display/Quote mark | Bold | 44 / 30 px | the Testimonials card quote mark (`125:359`, `text-display-quote`, OD-236); Manrope despite the Display name; read with `get_variable_defs` 2026-12-08 |

**Geist Mono**

| Style | Weight | Size | Notes |
|---|---|---|---|
| Mono/Input | Regular | 20 | |
| Mono/Input Mobile | Regular | 16 | |
| Mono/Small | Regular | 12 | |
| Mono/Small Strong | Medium | 12 | +1.2 px tracking |
| Mono/Eyebrow | Medium | 11 | +1.32 px tracking |
| Mono/XSmall | Regular | 11 | |
| Mono/Micro | Medium | 9 | used by the public Tech Stack monogram tile (`2019:2429`); read with `get_variable_defs` 2026-12-08 |
| Mono/Nano | Medium | 7 | three-character monogram tile (`2019:2479`); read with `get_variable_defs` 2026-12-08 |

### Spacing (4 px grid, gap and padding tokens)

Use space/4 inside controls, space/6 between cards, space/12+ between page sections.

| Token | px | Token | px |
|---|---|---|---|
| space/0-5 | 2 | space/6 | 24 |
| space/1 | 4 | space/7 | 28 |
| space/1-5 | 6 | space/8 | 32 |
| space/2 | 8 | space/10 | 40 |
| space/2-5 | 10 | space/12 | 48 |
| space/3 | 12 | space/14 | 56 |
| space/3-5 | 14 | space/16 | 64 |
| space/4 | 16 | space/20 | 80 |
| space/5 | 20 | | |

### Radius (based on shadcn `--radius: 10px`)

| Token | px | Use |
|---|---|---|
| radius/xs | 4 | Tags, small chips, heat cells, checkboxes |
| radius/sm | 6 | Input inner parts, small buttons |
| radius/md | 8 | Buttons, inputs, nav items |
| radius/lg | 10 | Tiles, menus, banners |
| radius/xl | 14 | Cards and panels |
| radius/2xl | 16 | Dialogs, auth cards, large containers |
| radius/3xl | 28 | Device frames, bottom sheets |
| radius/full | 9999 | Pills, avatars, switches |

Nest smaller radii inside larger ones (card xl → button md).

### Elevation (effect styles)

Prefer borders for structure; use shadows only for things that float.

| Style | CSS box-shadow | Use |
|---|---|---|
| Shadow/xs | `0 1px 2px 0 rgba(0,0,0,0.08)` | Selected segment, tiny lift |
| Shadow/sm | `0 8px 24px -8px rgba(0,0,0,0.05)` | Auth cards, resting raised cards |
| Shadow/md | `0 1px 3px 0 rgba(0,0,0,0.04), 0 8px 24px -4px rgba(0,0,0,0.08)` | Toasts, save bar, dropdown menus, dragged rows |
| Shadow/lg | `0 24px 48px -12px rgba(0,0,0,0.16)` | Dialogs, floating action buttons |
| Shadow/sheet | `-8px 0 40px 0 rgba(0,0,0,0.18)` | Side sheets from the right |
| Shadow/top | `0 -4px 16px 0 rgba(0,0,0,0.06)` | Sticky bottom bars on mobile |
| Focus/ring | `0 0 0 3px rgba(34,197,94,0.3)` + 1px `ring` border | Focus and live indicators |
| Focus/ring-error | `0 0 0 3px rgba(220,38,38,0.2)` + 1px `destructive` border | Invalid fields |

## Not yet covered

- Dark mode token values and the Blue, Violet, Orange and Rose accent ramps (the Themes page and the Foundations "Themes" symbol hold them).
- Icon list details beyond the names in the Components page.
- Per-screen layout detail and assets (not needed until implementation starts).

---

# Node index by feature (Figma links)

Generated 2026-11-24 from the live Figma file through the **local Figma desktop MCP** (`127.0.0.1:3845`). Every link opens the exact node. Node ids use `:` in the API and `-` in URLs. The file was re-read after the owner updated it.

**Completeness:** this section is the curated, clickable view (screens, sections and components by feature). The exhaustive list of every container node in the file (6,026 frames, sections, components and instances, all pages, all nesting levels) is in `docs/figma-design/nodes/` (one file per Figma page, index in `docs/figma-design/README.md`). Use that file to find any node id; it has the link template.

**Newly seen since the first pass:** `Admin v2 — SEO` screen (admin SEO fields) and the `OG Image / Default` component (Open Graph image design). Everything else listed below is confirmed present in the updated file (the first pass did not look at every state frame, so items such as the Experience gallery lightbox, the Blog hover thumbnail preview, the skip link, the reduced-motion state and the rich-text style guide are listed here for the first time).

## 1. Public site pages (4 sizes per feature)

Desktop 1920 is page `04`, Desktop 1440 is `05`, Tablet 768 is `06`, Mobile 390 is `07`. Heights are in px.

| Feature | 1920 | 1440 | 768 | 390 |
|---|---|---|---|---|
| Home | [2062:5743 (6475)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-5743) | [2062:5744 (6475)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-5744) | [65:2569 (6744)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=65-2569) | [2062:6940 (8872)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6940) |
| Experience list | [69:587 (1824)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=69-587) | [2019:2664 (1824)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2019-2664) | [73:1627 (1858)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1627) | [69:1324 (2246)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=69-1324) |
| Experience detail | [62:776 (1909)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=62-776) | [2062:6243 (1909)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6243) | [2062:6559 (1884)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6559) | [2062:6941 (1897)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6941) |
| Project list | [68:468 (1905)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=68-468) | [2019:2908 (1905)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2019-2908) | [73:1448 (1917)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1448) | [68:1068 (2803)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=68-1068) |
| Project detail | [62:873 (2387)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=62-873) | [2062:6242 (2387)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6242) | [73:1006 (2246)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1006) | [2062:6942 (2013)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-6942) |
| Blog list | [63:923 (1619)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=63-923) | [2019:3077 (1619)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2019-3077) | [73:1237 (1603)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1237) | [65:4803 (1793)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=65-4803) |
| Blog post | [63:814 (2120)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=63-814) | [2019:3149 (2120)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2019-3149) | [73:1120 (2072)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1120) | [65:4686 (2015)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=65-4686) |
| About | [2022:1742 (3014)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-1742) | [2022:3054 (3014)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-3054) | [2022:4360 (3160)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-4360) | [2022:5618 (3835)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-5618) |
| Contact | [2022:1601 (1566)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-1601) | [2022:2913 (1566)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-2913) | [2022:4219 (1533)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-4219) | [2022:5477 (1500)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-5477) |
| Privacy Policy | [2022:2057 (1350)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-2057) | [2022:3365 (1350)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-3365) | [2022:4671 (1334)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-4671) | [2022:5929 (1304)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-5929) |
| Terms | [2022:2139 (1350)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-2139) | [2022:3447 (1350)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-3447) | [2022:4753 (1334)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-4753) | [2022:6011 (1304)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2022-6011) |
| 404 | [63:1045 (1190)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=63-1045) | [2019:3225 (1190)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2019-3225) | [73:1370 (1156)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=73-1370) | [65:4936 (989)](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=65-4936) |

- Mobile overlay: **Overlay / Menu sheet** [2025:1981](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2025-1981) (390 × 844), the right-side sheet menu.

Note: some screens (Home at 1920, 1440 and 390; Experience detail and Project detail at some sizes) are Figma components (symbols) rather than plain frames. They are still full screens; the link goes to the same node either way.

## 2. Public site pieces by feature

### Navigation and layout (components)

Section [67:1501](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=67-1501)

- Nav Link: [39:235](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=39-235)
- Text Link: [64:1542](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=64-1542)
- Section Header: [55:275](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=55-275)
- Divider / Hatch: [55:286](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=55-286)

### Sticky navigation (components)

Section [150:312](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=150-312)

- Sticky Navbar / Desktop: [150:488](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=150-488)
- Sticky Navbar / Mobile: [150:536](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=150-536)
- Back to Top: [150:549](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=150-549)

### Actions and feedback

Section [67:1502](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=67-1502)

- Button: [59:441](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=59-441)
- Icon Button: [59:458](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=59-458)
- Toast / Copied: [59:459](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=59-459)

### Content cards (Experience, Project, Blog)

Section [67:1503](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=67-1503)

- Experience Card: [20:32](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=20-32)
- Project Card: [32:115](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=32-115)
- Blog Post Row: [60:377](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=60-377)

### Forms and inputs

Section [114:7117](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=114-7117)

- Input: [87:717](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-717)
- Textarea: [87:718](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-718)
- Chip: [87:725](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-725)
- Switch: [74:653](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=74-653)
- Checkbox: [115:752](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-752)
- Radio: [115:759](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-759)
- Search Field: [115:760](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-760)
- Segmented Control: [115:788](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-788)

### Overlays and feedback

Section [114:7118](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=114-7118)

- Toast: [87:872](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-872)
- Dialog: [87:873](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-873)
- Empty State: [87:904](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-904)
- Skeleton Row: [87:921](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-921)
- Menu Item: [116:759](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=116-759)
- Dropdown Menu: [116:762](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=116-762)
- Tooltip: [116:805](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=116-805)
- Bottom Sheet: [116:809](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=116-809)

### Data display

Section [114:7119](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=114-7119)

- Badge / Status: [74:679](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=74-679)
- Stat Card: [85:689](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=85-689)
- Tab: [85:688](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=85-688)
- Badge / Count: [115:793](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-793)
- Avatar: [115:848](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=115-848)

### Icons

Section [67:1500](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=67-1500)

- Icons (Hugeicons · stroke-rounded): [64:919](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=64-919)

### SEO / Open Graph

- OG Image / Default: [2095:9965](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2095-9965) (298 × 150). Template for the generated OG images.

### Cover backgrounds (64, React Bits)

Section [133:312](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-312). [Flux Lines](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-314), [Pattern Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-326), [Micro Slats](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-340), [Shape Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-348), [Gradient Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-357), [Web Threads](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-366), [Topography](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-378), [Sliced Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-389), [Floating Lines](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-402), [Line Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-410), [Plasma Wave](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-418), [Waves](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-425), [Threads](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-438), [Magnet Lines](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-446), [Ghost Fibers](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-453), [Silk](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-466), [Light Tunnel](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-480), [Lightfall](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-491), [Prism](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-500), [Dark Veil](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-507), [Light Pillar](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-519), [Side Rays](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-527), [Light Rays](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-534), [Soft Aurora](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-543), [Aurora](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-550), [Prismatic Burst](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-561), [Beams](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-572), [Gradient Blinds](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-581), [Hyperspeed](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-591), [Lightning](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-600), [Orb](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-610), [Magic Rings](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-624), [Antigravity](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-641), [Particles](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-712), [Pixel Snow](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-783), [Galaxy](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-854), [Dot Field](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-925), [Dot Grid](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1190), [Ballpit](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1455), [Pixel Blast](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1526), [Holo Mosaic](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1598), [Acid Squares](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1719), [Grid Scan](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1832), [Ripple Grid](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-1945), [Grid Distortion](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2037), [Grid Motion](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2150), [Shape Grid](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2263), [Liquid Ether](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2331), [Ferrofluid](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2336), [Molten Metal](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2341), [Color Bends](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2346), [Plasma](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2351), [Grainient](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2356), [Iridescence](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2361), [Liquid Chrome](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2366), [Balatro](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2371), [Aero Shards](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2376), [Gradient ASCII](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2382), [CRT Warp](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2437), [Scanner](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2492), [Radar](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2547), [Dither](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2602), [Faulty Terminal](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2657), [Letter Glitch](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=133-2712)

## 3. Interaction states, data states and flows (page 08)

Page [08 · States & flows](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=67-1339)

- **Interaction states & flows**: [46:256](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=46-256)
  - Projects / Hover state preview: [32:226](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=32-226)
  - Let's Talk / Form steps & states: [37:231](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=37-231)
  - Skip link / keyboard focus: [64:1498](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=64-1498)
  - Tech Stack / Reduced motion: [65:5014](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=65-5014)
  - Blog / Hover thumbnail preview: [146:8706](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=146-8706)
  - Experience / Gallery lightbox — Desktop: [2062:13849](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-13849)
- **Data states (loading · empty · error · edge cases · rich text)**: [56:774](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=56-774)
  - Projects / Loading: [2062:13855](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-13855)
  - Experience / Loading: [56:358](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=56-358)
  - GitHub / Loading: [56:374](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=56-374)
  - GitHub / Error: [56:752](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=56-752)
  - Blog / Empty: [2062:13856](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-13856)
  - Edge cases (long / missing content): [58:303](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=58-303)
  - Rich text style guide (backend content): [58:401](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=58-401)
- **Navigation on scroll**: [124:340](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=124-340)
  - Sticky navbar · Desktop (scrolled to Projects): [124:341](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=124-341)
  - Sticky navbar · Mobile (closed): [124:379](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=124-379)
  - Sticky navbar · Mobile (section menu open): [124:391](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=124-391)
  - Back to Top: [150:850](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=150-850)

## 4. Admin panel (page 09), by feature

Page [09 · Admin panel](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=74-647). Desktop admin is 1440 wide, mobile admin is 390.


### Admin components (app shell)

Section [85:648](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=85-648)

- Admin / Nav Item: [85:679](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=85-679) (736 × 68)
- Admin / Save Bar: [87:837](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=87-837) (808 × 274)
- Admin / Sidebar: [89:893](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=89-893) (256 × 900)
- Admin / Topbar: [89:1060](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=89-1060) (1184 × 64)
- Admin / Mobile App Bar: [107:4776](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=107-4776) (422 × 240)
- Admin / Mobile Tab Bar: [107:4909](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=107-4909) (422 × 456)
- Admin / Mobile Action Bar: [107:4960](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=107-4960) (422 × 266)
- Admin / Gallery Item: [152:6663](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=152-6663) (1260 × 256)

### 01 · Foundation

Section [102:4970](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4970)

- Admin v2 — Shell (template): [90:817](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=90-817) (1440 × 900)
- Admin v2 — Sign in: [101:4707](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=101-4707) (1440 × 900)
- Admin v2 — Sign in · 2-step code: [101:4764](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=101-4764) (1440 × 900)
- Admin v2 — UX decisions: [102:4977](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4977) (1440 × 588)

### 02 · Overview & site

Section [102:4971](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4971)

- Admin v2 — Overview: [2062:7232](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-7232) (1440 × 942)
- Admin v2 — Sections & layout: [91:1178](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=91-1178) (1440 × 900)
- Admin v2 — Settings: [99:3409](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=99-3409) (1440 × 2634)
- Admin v2 — SEO: [2088:16351](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2088-16351) (1440 × 1948)

### 03 · Content · Profile & experience

Section [102:4972](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4972)

- Admin v2 — Profile & hero: [96:2488](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=96-2488) (1440 × 1912)
- Admin v2 — Experience: [92:1451](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=92-1451) (1440 × 900)
- Admin v2 — Edit experience: [2062:8518](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-8518) (1440 × 3228)
- Admin v2 — Edit experience · Leave without saving: [100:5184](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=100-5184) (1440 × 3228)
- Admin v2 — Profile & hero · Choose cover background: [135:4979](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=135-4979) (1440 × 1912)

### 04 · Content · Projects, education, tech

Section [102:4973](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4973)

- Admin v2 — Projects: [94:1950](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=94-1950) (1440 × 900)
- Admin v2 — Education: [97:2996](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=97-2996) (1440 × 900)
- Admin v2 — Tech stack: [97:2615](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=97-2615) (1440 × 1208)
- Admin v2 — Edit project: [163:6719](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=163-6719) (1440 × 3318)

### 05 · Content · Blog

Section [102:4974](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4974)

- Admin v2 — Blog: [98:3032](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=98-3032) (1440 × 900)
- Admin v2 — Write post: [98:3312](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=98-3312) (1440 × 1505)

### 06 · Inbox

Section [102:4975](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4975)

- Admin v2 — Messages: [95:2162](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=95-2162) (1440 × 927)
- Admin v2 — Messages · Confirm delete: [100:4755](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=100-4755) (1440 × 927)
- Admin v2 — Messages · Deleted (toast): [100:4890](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=100-4890) (1440 × 927)

### 07 · States & feedback

Section [102:4976](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=102-4976)

- Admin v2 — States & feedback: [101:4462](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=101-4462) (1440 × 1369)

### 08 · Mobile admin

Section [108:4654](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=108-4654)

- Mobile — Overview: [2062:12568](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-12568) (390 × 844)
- Mobile — Content: [2062:12638](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-12638) (390 × 844)
- Mobile — Create (sheet): [108:4921](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=108-4921) (390 × 844)
- Mobile — Experience: [108:5117](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=108-5117) (390 × 844)
- Mobile — Experience · Actions (sheet): [108:5227](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=108-5227) (390 × 844)
- Mobile — Edit experience: [109:4940](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=109-4940) (390 × 844)
- Mobile — Projects: [109:5057](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=109-5057) (390 × 844)
- Mobile — Messages: [2062:13711](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-13711) (390 × 844)
- Mobile — Message detail: [109:5263](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=109-5263) (390 × 844)
- Mobile — Site: [109:5316](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=109-5316) (390 × 844)
- Mobile — Cover background: [135:6425](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=135-6425) (390 × 844)
- Mobile — Edit experience · Gallery: [2062:13710](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-13710) (390 × 844)

## 5. Themes (page 02)

Page [02 · Themes](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2012-907)

- Home — Desktop 1920 · Dark: [2062:46856](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-46856)
- Home — Mobile 390 · Dark: [2062:48871](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-48871)
- Admin v2 — Overview · Dark: [2062:50880](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-50880)
- Home — Mobile 390 · Green · Light: [2062:51214](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-51214)
- Home — Mobile 390 · Blue · Light: [2062:53223](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-53223)
- Home — Mobile 390 · Violet · Light: [2062:55232](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-55232)
- Home — Mobile 390 · Orange · Light: [2062:57241](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-57241)
- Home — Mobile 390 · Rose · Light: [2062:59250](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-59250)
- Home — Mobile 390 · Blue · Dark: [2062:61259](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-61259)

## 6. Foundations (page 01)

Page [01 · Foundations](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=117-647)

- Foundations · Intro: [117:648](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=117-648)
- Foundations · Color: [117:672](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=117-672)
- Foundations · Typography: [117:899](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=117-899)
- Foundations · Spacing: [118:2](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=118-2)
- Foundations · Radius: [118:92](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=118-92)
- Foundations · Elevation: [118:130](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=118-130)
- Foundations · Icons: [118:319](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=118-319)
- Foundations · Do & don’t: [118:567](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=118-567)
- Foundations · Themes: [2062:14008](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2062-14008)

## 7. Documentation and marketing pages

- Cover: [2010:159](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2010-159)
- Getting started: [2011:907](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2011-907)
- License & credits: [2005:159](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2005-159)
- Changelog: [2011:1023](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2011-1023)

**Marketing slides (page 10)**

- Slide 01 · Cover: [2037:5460](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-5460)
- Slide 02 · What’s inside: [2037:9294](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-9294)
- Slide 03 · Desktop: [2037:9373](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-9373)
- Slide 04 · Responsive: [2037:11234](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-11234)
- Slide 05 · Admin panel: [2037:11558](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-11558)
- Slide 06 · Editors: [2037:11687](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-11687)
- Slide 07 · Mobile admin: [2037:18425](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2037-18425)
- Slide 08 · Dark mode: [2038:3190](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-3190)
- Slide 09 · Accent themes: [2038:6688](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-6688)
- Slide 10 · Components: [2038:15412](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-15412)
- Slide 11 · Tokens: [2038:15658](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-15658)
- Slide 12 · States & flows: [2038:16042](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-16042)
- Slide 13 · Get Plinth: [2038:16283](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2038-16283)
- Overview · Why Plinth: [2078:36775](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2078-36775)

**Patterns (page 11, 40 band patterns, 1200 × 800)**

[Sunset](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5340), [Ocean](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5353), [Forest](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5366), [Candy](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5379), [Monochrome](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5392), [Lavender](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5408), [Citrus](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5421), [Terracotta](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5437), [Mint](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5452), [Midnight](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5467), [Berry](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5482), [Desert](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5495), [Aurora](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5508), [Peach](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5524), [Nordic](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5539), [Retro 70s](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5552), [Neon](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5567), [Coffee](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5580), [Sakura](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5596), [Lagoon](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2059-5609), [Tangerine](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9694), [Seafoam](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9715), [Blush](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9736), [Cobalt](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9760), [Olive](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9783), [Grape](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9812), [Coral Reef](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9837), [Charcoal Gold](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9859), [Lemonade](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9885), [Arctic](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9914), [Matcha](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9940), [Bubblegum](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9962), [Rust](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-9987), [Twilight](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10008), [Lime Punch](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10033), [Spice](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10062), [Pastel Dream](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10087), [Deep Sea](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10111), [Sand & Sky](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10138), [Electric](https://www.figma.com/design/bzm1eqfWbHOL4v1d5t1ezK/Plinth?node-id=2075-10164)

## 8. How the node index is used

Before starting a module, its feature spec lists the nodes from this index that it uses (all four sizes, all states, Light and Dark). If a screen or state needed by a module is not listed here, the builder stops and asks the owner for the node link instead of guessing.

