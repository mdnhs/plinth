# Design system: spec

Feature code `DSN`. Source: Figma page `03 · Components` (`docs/figma-design/nodes/03-components.md`) and `01 · Foundations`; tokens in `docs/figma-design/tokens.md`. The cover backgrounds (Figma section `133:312`, 64 items) belong to the separate `COV` feature, and the rich-text editor to `RTE`.

**Status: done**

Every component case means: implemented from the Figma node, using tokens and shadcn/ui primitives where they fit; matches Figma in Light and Dark and every accent (strict layer: geometry and computed styles; visual layer: screenshot against the committed Figma baseline); keyboard and screen-reader behavior correct; gallery page entry exists.

## Foundations

- **DSN-001** All 30 semantic tokens exist as CSS variables for Light and Dark with the values in `tokens.md`, and flip with the `dark` class.
- **DSN-002** The four extra accent ramps (Blue, Violet, Orange, Rose) and Green exist as `--accent-50..950` and switch with a `data-accent` attribute; `brand`, `ring` and heatmap tokens follow the accent; `success` stays green.
- **DSN-003** Tokens not shown in the Themes frame (overlay, success-strong, warning-border, destructive-muted, destructive-strong, chart/heat-0..4, brand-subtle) have Dark values extracted from Figma and recorded in `tokens.md`.
- **DSN-004** Fonts Bricolage Grotesque, Manrope and Geist Mono load through `next/font` with the variation settings Figma uses (`opsz 14, wdth 100` for Bricolage); no layout shift.
- **DSN-005** Every text style in `analysis.md` (35) exists as a utility with exact size, line-height, weight and letter-spacing.
- **DSN-006** Spacing scale `space/0-5..20`, radius scale `radius/xs..full` (base 10 px) and the 8 elevation/focus effects match Figma exactly and are available as theme values.
- **DSN-007** In the dev gallery and the admin (cookie override `plinth-mode` / `plinth-accent`), theme mode and accent are applied on the server (no flash) and can be changed without a reload; reduced-motion is respected globally. The public site theme (the owner's saved theme) is covered by SET-009..011 in `docs/features/site-settings/spec.md`.
- **DSN-008** Hugeicons stroke-rounded icons (45 listed in Figma `Icons`, plus `quote-down` (undrawn, OD-231)) are available through one `Icon` wrapper with the 1.5 px stroke.
- **DSN-009** A dev-only gallery route lists every component, variant and state, Light and Dark and each accent. In production it is not reachable: `src/proxy.ts` answers `/dev/*` with 404 (the route itself is still compiled), and `scripts/check-prod-routes.mjs` proves only that no gallery content is prerendered into the build.
- **DSN-010** Visual comparison tolerance is calibrated once (documented in `docs/testing.md`) and the committed Figma baselines exist for every case below.

## Foundations · Icons (section `67:1500`)

- **DSN-011** The 45 icon components of Figma node `64:919` exist in the `Icon` wrapper with the same names: mail-01, file-01, github, linkedin, facebook-01, copy-01, arrow-up-right-01, arrow-right-02, location-01, globe-02, refresh, arrow-down-01, arrow-up-01, dashboard-square-01, layers-01, user, briefcase-01, code-folder, mortarboard-01, code, note-edit, inbox, settings-01, logout-01, search-01, drag-drop-vertical, view, more-horizontal, plus-sign, calendar-03, upload-04, checkmark-circle-02, alert-circle, delete-02, pencil-edit-02, laptop, smartphone, cancel-01, lock, sent, link-01, image-01, menu-01, tick-02, arrow-left-01. Slices may add a drawn icon the library frame lacks: note-01 (the Blog empty state badge `56:768`, 2026-12-08), quote-down (the Testimonials quote mark, undrawn, OD-231, 2026-12-08) and loading-03 (the Let's Talk sending state `60:391`, MSG-073, 2026-12-08), 48 names in all.

## Navigation & layout (section `67:1501`)

### Nav Link (node `39:235`)

- **DSN-012** Every variant and state matches Figma: State=Default (`39:231`), State=Active (`39:233`), State=Hover (`60:366`), State=Focus (`60:368`).
- **DSN-013** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-014** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Text Link (node `64:1542`)

- **DSN-015** Every variant and state matches Figma: State=Default (`64:1530`), State=Hover (`64:1534`), State=Focus (`64:1538`).
- **DSN-016** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-017** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Section Header (node `55:275`)

- **DSN-018** Matches the Figma component.
- **DSN-019** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-020** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Divider / Hatch (node `55:286`)

- **DSN-021** Matches the Figma component.
- **DSN-022** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-023** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Actions & feedback (section `67:1502`)

### Button (node `59:441`)

- **DSN-024** Every variant and state matches Figma: Variant=Primary, State=Default (`59:366`), Variant=Primary, State=Hover (`59:371`), Variant=Primary, State=Focus (`59:376`), Variant=Primary, State=Pressed (`59:381`), Variant=Primary, State=Disabled (`59:386`), Variant=Outline, State=Default (`59:391`), Variant=Outline, State=Hover (`59:396`), Variant=Outline, State=Focus (`59:401`), Variant=Outline, State=Pressed (`59:406`), Variant=Outline, State=Disabled (`59:411`), Variant=Ghost, State=Default (`59:416`), Variant=Ghost, State=Hover (`59:421`), Variant=Ghost, State=Focus (`59:426`), Variant=Ghost, State=Pressed (`59:431`), Variant=Ghost, State=Disabled (`59:436`), Variant=Destructive, State=Default (`85:697`), Variant=Destructive, State=Hover (`85:701`), Variant=Destructive, State=Disabled (`85:705`).
- **DSN-025** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-026** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Icon Button (node `59:458`)

- **DSN-027** Every variant and state matches Figma: Size=Large, State=Default (`59:442`), Size=Large, State=Hover (`59:446`), Size=Large, State=Focus (`59:450`), Size=Large, State=Pressed (`59:454`), Size=Medium, State=Default (`114:7120`), Size=Medium, State=Hover (`114:7124`), Size=Medium, State=Focus (`114:7128`), Size=Medium, State=Pressed (`114:7132`), Size=Small, State=Default (`114:7136`), Size=Small, State=Hover (`114:7140`), Size=Small, State=Focus (`114:7144`), Size=Small, State=Pressed (`114:7148`).
- **DSN-028** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-029** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Toast / Copied (node `59:459`)

- **DSN-030** Matches the Figma component.
- **DSN-031** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-032** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Content cards (section `67:1503`)

### Experience Card (node `20:32`)

- **DSN-033** Every variant and state matches Figma: State=Open (`20:2`), State=Closed (`20:22`).
- **DSN-034** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-035** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Project Card (node `32:115`)

- **DSN-036** Every variant and state matches Figma: State=Default (`32:40`), State=Hover (`32:65`), State=Dimmed (`32:90`).
- **DSN-037** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-038** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Blog Post Row (node `60:377`)

- **DSN-039** Every variant and state matches Figma: State=Default (`41:236`), State=Hover (`60:370`).
- **DSN-040** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-041** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Forms & inputs (section `114:7117`)

### Input (node `87:717`)

- **DSN-042** Every variant and state matches Figma: State=Default (`87:661`), State=Focus (`87:674`), State=Error (`87:687`), State=Error focus (`170:159`), State=Disabled (`87:704`).
- **DSN-043** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-044** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Textarea (node `87:718`)

- **DSN-045** Matches the Figma component.
- **DSN-046** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-047** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Chip (node `87:725`)

- **DSN-048** Matches the Figma component.
- **DSN-049** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-050** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Switch (node `74:653`)

- **DSN-051** Every variant and state matches Figma: State=On (`74:649`), State=Off (`74:651`).
- **DSN-052** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-053** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Checkbox (node `115:752`)

- **DSN-054** Every variant and state matches Figma: State=Unchecked (`115:737`), State=Checked (`115:740`), State=Indeterminate (`115:745`), State=Disabled (`115:749`).
- **DSN-055** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-056** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Radio (node `115:759`)

- **DSN-057** Every variant and state matches Figma: State=Unchecked (`115:753`), State=Checked (`115:756`).
- **DSN-058** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-059** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Search Field (node `115:760`)

- **DSN-060** Matches the Figma component.
- **DSN-061** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-062** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Segmented Control (node `115:788`)

- **DSN-063** Every variant and state matches Figma: Active=1 (`115:767`), Active=2 (`115:774`), Active=3 (`115:781`).
- **DSN-064** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-065** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Overlays & feedback (section `114:7118`)

### Toast (node `87:872`)

- **DSN-066** Every variant and state matches Figma: Type=Success (`87:838`), Type=Error (`87:849`), Type=Info (`87:861`).
- **DSN-067** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-068** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Dialog (node `87:873`)

- **DSN-069** Matches the Figma component.
- **DSN-070** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-071** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Empty State (node `87:904`)

- **DSN-072** Matches the Figma component.
- **DSN-073** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-074** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Skeleton Row (node `87:921`)

- **DSN-075** Matches the Figma component.
- **DSN-076** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-077** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Menu Item (node `116:759`)

- **DSN-078** Every variant and state matches Figma: State=Default (`116:740`), State=Hover (`116:746`), State=Destructive (`116:752`).
- **DSN-079** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-080** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Dropdown Menu (node `116:762`)

- **DSN-081** Matches the Figma component.
- **DSN-082** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-083** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Tooltip (node `116:805`)

- **DSN-084** Matches the Figma component.
- **DSN-085** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-086** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Bottom Sheet (node `116:809`)

- **DSN-087** Matches the Figma component.
- **DSN-088** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-089** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Data display (section `114:7119`)

### Badge / Status (node `74:679`)

- **DSN-090** Every variant and state matches Figma: Status=Published (`74:667`), Status=Draft (`74:670`), Status=Hidden (`74:673`), Status=New (`74:676`).
- **DSN-091** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-092** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Stat Card (node `85:689`)

- **DSN-093** Matches the Figma component.
- **DSN-094** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-095** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Tab (node `85:688`)

- **DSN-096** Every variant and state matches Figma: State=Default (`85:680`), State=Active (`85:684`).
- **DSN-097** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-098** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Badge / Count (node `115:793`)

- **DSN-099** Every variant and state matches Figma: Tone=Brand (`115:789`), Tone=Neutral (`115:791`).
- **DSN-100** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-101** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Avatar (node `115:848`)

- **DSN-102** Every variant and state matches Figma: Type=Image, Size=24 (`115:836`), Type=Image, Size=32 (`115:837`), Type=Image, Size=40 (`115:838`), Type=Image, Size=48 (`115:839`), Type=Initials, Size=24 (`115:840`), Type=Initials, Size=32 (`115:842`), Type=Initials, Size=40 (`115:844`), Type=Initials, Size=48 (`115:846`).
- **DSN-103** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-104** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Navigation · Sticky (on scroll) (section `150:312`)

### Sticky Navbar / Desktop (node `150:488`)

- **DSN-105** Every variant and state matches Figma: Active=Experience (`150:354`), Active=Projects (`150:379`), Active=GitHub (`150:406`), Active=Stack (`150:433`), Active=Education (`150:460`), Active=Blog (`150:487`).
- **DSN-106** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-107** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Sticky Navbar / Mobile (node `150:536`)

- **DSN-108** Every variant and state matches Figma: State=Closed (`150:534`), State=Open (`158:432`).
- **DSN-109** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-110** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

### Back to Top (node `150:549`)

- **DSN-111** Matches the Figma component.
- **DSN-112** Renders correctly in Light and Dark and in each accent; geometry and computed styles equal the Figma values.
- **DSN-113** Keyboard, focus ring and accessible name/role are correct (axe clean); disabled and error states are announced where they exist.

## Behaviour without a Figma node

### Smooth scroll (`src/shared/ui/smooth-scroll`, master design section 13)

- **DSN-114** The public site scrolls smoothly with Lenis (`SmoothScroll` in the `(site)` layout, anchor links smoothed too, destroyed on unmount). It is off while the visitor prefers reduced motion and follows a change of that setting; wheel and touch scrolling inside a dialog (`role="dialog"`), a scroll-locked area (`data-scroll-locked`) or anything marked `data-lenis-prevent` stays native, so the lightbox, the mobile menu and scrollable panels keep their own scroll. Unit tests only (`smooth-scroll.test.tsx`); there is nothing to compare with Figma.

## Out of scope here

- Cover backgrounds (`COV`), rich-text editor (`RTE`), site and admin screens (their own feature specs), the `OG Image / Default` template (`SEO`).
