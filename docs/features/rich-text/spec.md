# Rich text: spec

Feature code `RTE`. Source: design spec section 17b ("Rich text (every long-text field)"), master plan Global Constraints and Review Focus 2. First consumer: Experience details (`docs/features/experience/spec.md`); later blog, about and projects reuse it unchanged.

**Status: draft**

**Delivered: RTE-001..RTE-005, RTE-010..RTE-015, RTE-020..RTE-022**

Task 1 of `docs/superpowers/plans/2026-12-05-experience.md` built the shared editor and renderer. RTE-010 is built (lazy `next/dynamic`, `ssr: false`) and asserted on the production build for `/`, `/experience` and a detail page (`e2e/platform/rich-text-bundles.spec.ts` seeds published roles; Task 6). Task 6 added two renderer variants that follow the public page frames rather than the style guide: `timeline` (public timeline cards, OD-130) and `detail` (the detail page body: list text `muted-foreground`, items 4px apart, OD-134); `article` and `card` are unchanged.

Figma (file `bzm1eqfWbHOL4v1d5t1ezK`): editor field `Field / Details` (`100:5236`: toolbar `100:5241`, document `100:5263`) in `Admin v2 — Edit experience` (`2062:8518`); rendered content `Rich text style guide (backend content)` (`58:401`) and the article blocks of the detail pages (`62:833`, `2062:6243`). The blog "Write post" editor (`98:3455`, floating toolbar `98:3506`) is the blog slice's variant and is not built here.

Owner questions: `OD-115`, `OD-116` in `docs/figma-issues.md`.

## Shape and safety

- **RTE-001** One extension set, `src/shared/lib/rich-text/extensions.ts`, is used by both the editor and the renderer: doc, paragraph, text, hardBreak, heading (levels 2 and 3), bold, italic, underline, bulletList, orderedList, listItem, link, image, code, codeBlock, blockquote. Nothing else is registered anywhere.
- **RTE-002** Content is stored as Tiptap/ProseMirror JSON. `richTextDocSchema` (Zod) accepts only the node and mark types of RTE-001 with their allowed attributes, at most 20,000 characters of text, 5,000 nodes (every node counts: doc, blocks, list items, text, hard breaks, images; marks do not), 100 images and depth 8; the node and image caps are checked on the raw value first, iteratively, so oversized input is refused in linear time. `normalizeRichText(doc)` drops unknown nodes/marks and attributes (keeping their text), never throws (input nested deeper than 64 raw levels is dropped) and is applied on every save (`richTextInputSchema`: caps, normalize, validate).
- **RTE-003** Links: only `https:`, `http:`, `mailto:` and site-relative `/…` or `#…` hrefs survive normalization; `javascript:`, `data:` and others lose the link mark. The renderer adds `target="_blank" rel="noopener noreferrer"` to external links and nothing to internal ones.
- **RTE-004** Images: `src` must be an app image upload key (`uploadKeySchema` with a jpg, png, webp or avif extension; never a PDF key), never a URL; images render only under an `https://` media base URL with a hostname and no query or fragment, used in its normalized form (or a same-site `/…` path); `alt` is required (empty string allowed only when marked decorative); width and height are stored. Pasted remote images and `<img>` with other sources are removed.
- **RTE-005** Pasting HTML containing `<script>`, event-handler attributes, `<iframe>`, `<style>` or unknown elements keeps only the allowed structure and text; a test pastes such HTML and asserts the stored JSON and the rendered HTML.

## Editor (`src/shared/ui/rich-text-editor`)

- **RTE-010** `RichTextEditor({ value, onChange, label, describedBy?, placeholder?, onUploadImage? })` is a client component loaded with `next/dynamic` (`ssr: false`); no Tiptap code is in any public route chunk (asserted on the production build manifest of `/`, `/experience` and a detail page).
- **RTE-011** Compact toolbar (`100:5241`): Paragraph ▾ (Paragraph, Heading, Subheading = h2, h3; OD-115), Bold, Italic, Underline, Bullet list, Numbered list, Link, Image, Code. Buttons expose `aria-pressed` for active marks; the toolbar is `role="toolbar"` with roving tabindex (←/→, Home, End). Strict and visual layers against `100:5236` in Light; strict in Dark and one non-green accent.
- **RTE-012** Document area (`100:5263`) uses the card variant typography of RTE-021, the project focus ring on the field, and the placeholder when empty; keyboard shortcuts Mod-B, Mod-I, Mod-U, Mod-Z/Shift-Mod-Z work.
- **RTE-013** Link tool opens a popover (OD-116) with a URL Input and Apply / Remove; an invalid URL shows the field error and applies nothing.
- **RTE-014** Image tool calls `onUploadImage(file)` (the caller's R2 presign + process flow) and inserts the image with the alt text asked in the same popover; when `onUploadImage` is absent or storage is not configured the button is disabled with a tooltip.
- **RTE-015** Editor accessibility: the editable region has `role="textbox"`, `aria-multiline`, the field label and description; axe clean in Light and Dark.

## Renderer (`RichTextContent`)

- **RTE-020** `RichTextContent({ doc, variant: "article" | "card" })` is a server component that renders `normalizeRichText(doc)` without a DOM: a strict, escaping serializer for exactly the RTE-001 nodes and marks that gives the same markup as Tiptap's `generateHTML` for that set (parity test); it ships no client JavaScript and renders nothing for an empty document (`isEmptyRichText`).
- **RTE-021** Typography per `58:401`: h2 → Heading/H3, h3 → Heading/H4, p / strong / a, ul, ol, blockquote, inline code, pre > code; `card` variant uses the Experience Card details sizes (Body/Small), `article` the detail-page sizes. Strict layer per element in Light and Dark; visual layer against `58:401`.
- **RTE-022** `toPlainText(doc, max)` returns the text content with single spaces between blocks, cut at a word boundary with "…"; used for `detailsText` and SEO fallbacks.
