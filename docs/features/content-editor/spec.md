# Content editor kit: spec

Feature code `CED`. Source: the Experience editor (`docs/features/experience/spec.md`, Tasks 4 and 5) whose admin pieces were extracted by Projects Task 1 (`docs/superpowers/plans/2026-12-06-projects.md`) so the Experience and Projects editors share one implementation. The kit is admin-only, has no routes, no tables and no Figma nodes of its own: every component is drawn inside the Experience and Projects editor frames and is compared with Figma there (EXP-034..EXP-043, EXP-050..EXP-053, PRJ-037..PRJ-044, PRJ-050..PRJ-052).

**Status: done**

**Delivered: CED-001..CED-007**

- The cases below are the kit's own behaviour, proven by unit tests in `src/features/content-editor/__tests__/`. What the kit renders inside a feature (cards, gallery, sharing card, actions sheet, readiness list) is proven by that feature's cases and e2e, not repeated here.

## Parts

- Server-safe entry `index.ts`: `EditorCard`, `MobileGroupLabel`, `ToggleRow`, `ReadinessList`, `mediaUrl`, `thumbKey`. Client entry `client.tsx` (no directive of its own; each component keeps its own boundary): those plus `ActionsSheet`, `ChipInput`, `GalleryCard`, `GalleryItem`, `MobileGallery`, `SharingCard`, `VisibilityCard`, the upload helpers and `useGalleryEditor`.
- Every component takes a `slotPrefix` (`"experience"` | `"project"`), so `data-slot` and `data-testid` values stay byte-identical for Experience and get `project-*` names for Projects.
- The kit imports no other feature except `@/features/admin-shell/client` (`adminFetch`); features import the kit only through its two entries.

## Chip input

- **CED-001** `ChipInput` labels its input, shows the `N / max` counter and the hint, and shows the placeholder only while there is no chip.
- **CED-002** A chip longer than `maxLength` is cut to it, a duplicate (in any letter case) is ignored, and the input is disabled once `max` chips exist (Enter, Backspace and × are proven through EXP-036 and PRJ-039).
- **CED-003** Suggestions are asked for with the typed text (`suggestions(typed)`), one is added on click, and they are hidden when the chip list is full.
- **CED-004** An `error` shows under the box and marks the input `aria-invalid`.

## Gallery upload queue

- **CED-005** `useGalleryEditor` is controlled (`gallery`, `onChange`) and takes the feature's own photo limit `max` (default 20) and size limit `maxBytes` (default 5 MB): files beyond the room left are not added (the "You can add up to N photos" toast says so), and a file over `maxBytes` becomes an Error tile ("Max N MB — try a smaller file") without being sent. Concurrency (two uploads finishing together, a caption typed while an upload finishes, dismissing an Error tile) is EXP-038 in the same test file.

## Uploads

- **CED-006** `precheckImage` checks a file against an `UploadRule` before anything is sent: JPG, PNG or WebP only (the rule's `typeMessage` otherwise), at most `maxBytes` ("Max N MB — try a smaller file", `formatSizeLimit`); an SVG passes only a rule with `svg: true` (logos, rasterised in the browser, OD-94).
- **CED-007** `uploadImage` presigns through `/api/admin/storage/presign`, PUTs the file to storage with progress (then reports 1), and posts `{ key, kind }` to the feature's process route, answering the processed image. Failures map to: the precheck's own failure (nothing is fetched), `storage_not_configured`, `invalid_type` with the server's `invalid_media` message (for example the 1600 px cover rule of PRJ-010), and `failed` for a storage PUT refused with a status or a network/CORS error.
