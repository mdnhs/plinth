/*
 * RTE-021: the typography of rendered rich text, shared by the renderer (both variants) and the editor's
 * document area (card variant, RTE-012). Pure class strings, so the editor can import them without the
 * server renderer.
 *
 * Figma `Rich text style guide (backend content)` 58:401 (article): h2 = Heading/H3 (24 line), h3 =
 * Heading/H4 (19 line); p = Body/Default in `muted-foreground`; strong SemiBold `foreground`; links
 * `foreground`, underlined from the font; ul / ol Body/Default `foreground-secondary`, markers outside with
 * 22.5px (1.5 em) indent; blockquote 2px `foreground` left rule, padding 16, Body/Large `foreground`; inline
 * code Mono/Small on `muted`, padding 2/6, radius sm (box 20 high); pre Mono/Small on `muted`, 1px `border`,
 * radius lg, padding 14/16; images at content width with radius lg (OD-115). Blocks are 12 apart (the
 * detail page's rich text 2019:2850).
 *
 * Card (Experience Card details 27:42 and the editor document 100:5263): Body/Small `foreground`, h2 =
 * Heading/H4 (19), blocks 8 apart; list items are drawn as "• text" lines 8 apart: the marker is a "• " (or
 * "1. ") before the item's first paragraph, in the text's own font, so wrapped lines start under it.
 * The card h3 is not drawn: Label/Strong (docs/figma-issues.md).
 *
 * Timeline (the public Experience Card details as the page frames draw them, `I2019:1893;27:43`, 390
 * `I65:1643;27:43`; OD-130): Body/Small `muted-foreground` lines 22 high with no space between blocks, h2 = Manrope
 * SemiBold 15 / 22 `foreground`, ul / ol markers outside with a 1.5 em (21px) indent. Figma's mixed-size text box is
 * 1px taller than its lines (177 for eight 22px lines), so the block carries 1px of bottom padding.
 *
 * Page (the About, Privacy and Terms bodies, `2022:2085` / `2022:2167`, PGS-092): the article headings, but
 * paragraphs and lists Body/Default `foreground-secondary` and blocks 16 apart (article: `muted-foreground`, 12);
 * long words and URLs break anywhere inside the 830 column.
 */
const shared = [
  "flex min-w-0 flex-col break-words",
  "[&_strong]:font-semibold [&_strong]:text-foreground",
  "[&_em]:italic [&_u]:underline",
  "[&_a]:text-foreground [&_a]:underline [&_a]:decoration-from-font [&_a]:[text-underline-position:from-font]",
  "[&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-space-1-5 [&_:not(pre)>code]:py-space-0-5 [&_:not(pre)>code]:text-mono-small [&_:not(pre)>code]:leading-4 [&_:not(pre)>code]:text-foreground",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_pre]:bg-muted [&_pre]:px-space-4 [&_pre]:py-space-3-5 [&_pre]:text-mono-small [&_pre]:leading-4 [&_pre]:text-foreground",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-foreground [&_blockquote]:pl-space-4 [&_blockquote]:text-foreground",
  "[&_img]:h-auto [&_img]:w-full [&_img]:rounded-lg",
].join(" ");

const variants = {
  article: [
    "gap-space-3 text-body-default text-muted-foreground",
    "[&_h2]:text-heading-h3 [&_h2]:leading-6 [&_h2]:text-foreground",
    "[&_h3]:text-heading-h4 [&_h3]:leading-[19px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[22.5px] [&_ol]:pl-[22.5px]",
    "[&_ul]:text-foreground-secondary [&_ol]:text-foreground-secondary",
    "[&_blockquote]:text-body-large",
  ].join(" "),
  card: [
    "gap-space-2 text-body-small text-foreground",
    "[&_h2]:text-heading-h4 [&_h2]:leading-[19px]",
    "[&_h3]:text-label-strong [&_h3]:leading-[19px]",
    "[&_ul]:flex [&_ul]:flex-col [&_ul]:gap-space-2 [&_ol]:flex [&_ol]:flex-col [&_ol]:gap-space-2 [&_li]:list-none",
    "[&_ul>li>p:first-child]:before:content-['•_'] [&_ol>li>p:first-child]:before:content-[counter(list-item)'._']",
  ].join(" "),
  // The detail page body as its frames draw it (`2019:2850`, OD-134): the article look, but list text in
  // `muted-foreground` and list items 4px apart. A heading after other blocks starts a new section 32 apart
  // (the project detail frame `2019:3014` draws "What I built" and "Impact" as blocks 32 apart, OD-154).
  detail: [
    "gap-space-3 text-body-default text-muted-foreground",
    "[&_h2]:text-heading-h3 [&_h2]:leading-6 [&_h2]:text-foreground [&>*+h2]:mt-space-5",
    "[&_h3]:text-heading-h4 [&_h3]:leading-[19px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[22.5px] [&_ol]:pl-[22.5px]",
    "[&_li+li]:mt-space-1",
    "[&_blockquote]:text-body-large",
  ].join(" "),
  page: [
    // `!`: the shared `break-words` sets the same property and wins the utility order otherwise (measured in Chrome).
    "gap-space-4 text-body-default text-foreground-secondary [overflow-wrap:anywhere]!",
    "[&_h2]:text-heading-h3 [&_h2]:leading-6 [&_h2]:text-foreground",
    "[&_h3]:text-heading-h4 [&_h3]:leading-[19px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[22.5px] [&_ol]:pl-[22.5px]",
    "[&_blockquote]:text-body-large",
  ].join(" "),
  // The blog post page body as its frames draw it (`2019:3177`, 390 `65:4714`): the article look, but paragraphs in
  // `foreground-secondary` (as the lists) and blocks 16 apart (h2 24 + p 48 + ul 72 + quote 28 + 3 x 16 = 220).
  post: [
    "gap-space-4 text-body-default text-foreground-secondary",
    "[&_h2]:text-heading-h3 [&_h2]:leading-6 [&_h2]:text-foreground",
    "[&_h3]:text-heading-h4 [&_h3]:leading-[19px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[22.5px] [&_ol]:pl-[22.5px]",
    "[&_blockquote]:text-body-large",
  ].join(" "),
  // The blog writing canvas (`98:3498`, OD-191): p = Body/Large `foreground` (17 / 28), h2 = Heading/H3 (24
  // line), blocks 20 apart (the drawn paragraph, H2 and paragraph sit 20 apart). Undrawn parts follow the
  // article look: h3 = Heading/H4, lists with outside markers, the shared quote, code and image rules.
  canvas: [
    "gap-space-5 text-body-large text-foreground",
    "[&_h2]:text-heading-h3 [&_h2]:leading-6 [&_h2]:text-foreground",
    "[&_h3]:text-heading-h4 [&_h3]:leading-[19px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[1.5em] [&_ol]:pl-[1.5em]",
  ].join(" "),
  timeline: [
    "pb-px text-body-small text-muted-foreground",
    "[&_h2]:text-[15px] [&_h2]:leading-[22px] [&_h2]:font-semibold [&_h2]:text-foreground",
    "[&_h3]:text-label-strong [&_h3]:leading-[22px] [&_h3]:text-foreground",
    "[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-[1.5em] [&_ol]:pl-[1.5em]",
  ].join(" "),
} as const;

export type RichTextVariant = keyof typeof variants;

export function richTextClassName(variant: RichTextVariant): string {
  return `${shared} ${variants[variant]}`;
}
