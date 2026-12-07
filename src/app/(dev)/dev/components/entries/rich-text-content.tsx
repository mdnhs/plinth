import type { ReactNode } from "react";
import type { RichTextBlock, RichTextDoc } from "@/shared/lib/rich-text/types";
import { RichTextContent } from "@/shared/ui/rich-text-content";

/*
 * Figma `Rich text style guide (backend content)` 58:401 (896x903): `background`, padding 32, rows 22 apart;
 * each row is a 150px Mono/XSmall label, a 24 gap and one element rendered by the real renderer (article
 * variant, one document per row). The image row uses the gallery image under public/design-system/rich-text.
 * The figcaption under the Figma image is not an RTE-001 node (the image has no caption attribute): the row
 * keeps its 8 + 16 px as an empty box that the visual test masks (docs/figma-issues.md). A second, card
 * variant instance shows the Experience Card typography. A third, page variant instance is the drawn Privacy
 * body (`2022:2085`, 830 wide, PGS-092).
 */
const MEDIA_BASE = "/design-system/rich-text";
const KEY = "uploads/2026/6f1c2a7e-4b3d-4c8e-9a1f-2d5e8b7c9a10.webp";
const t = (text: string) => ({ type: "text" as const, text });
const doc = (...content: RichTextBlock[]): RichTextDoc => ({ type: "doc", content });
const list = (...items: string[]) =>
  items.map((text) => ({
    type: "listItem" as const,
    content: [{ type: "paragraph" as const, content: [t(text)] }],
  }));

const rows: { name: string; label: string; doc: RichTextDoc; after?: ReactNode }[] = [
  {
    name: "h2",
    label: "h2 → Heading/H3",
    doc: doc({ type: "heading", attrs: { level: 2 }, content: [t("Key contributions")] }),
  },
  {
    name: "h3",
    label: "h3 → Heading/H4",
    doc: doc({ type: "heading", attrs: { level: 3 }, content: [t("Frontend architecture")] }),
  },
  {
    name: "p",
    label: "p · strong · a",
    doc: doc({
      type: "paragraph",
      content: [
        t("Paragraph text uses Body/Default in the muted colour. "),
        { type: "text", text: "Bold text", marks: [{ type: "bold" }] },
        t(" switches to the foreground colour, and "),
        {
          type: "text",
          text: "links",
          marks: [{ type: "link", attrs: { href: "/dev/components#rich-text-content" } }],
        },
        t(" are underlined."),
      ],
    }),
  },
  {
    name: "ul",
    label: "ul",
    doc: doc({
      type: "bulletList",
      content: list(
        "Design reusable component systems",
        "Automate repetitive engineering tasks",
        "Review code and mentor the team",
      ),
    }),
  },
  {
    name: "ol",
    label: "ol",
    doc: doc({
      type: "orderedList",
      attrs: { start: 1 },
      content: list("Measure the baseline", "Ship the smallest fix", "Measure again"),
    }),
  },
  {
    name: "blockquote",
    label: "blockquote",
    doc: doc({
      type: "blockquote",
      content: [{ type: "paragraph", content: [t("Make it work, make it right, make it fast.")] }],
    }),
  },
  {
    name: "code",
    label: "code (inline)",
    doc: doc({
      type: "paragraph",
      content: [{ type: "text", text: "useMemo()", marks: [{ type: "code" }] }],
    }),
  },
  {
    name: "pre",
    label: "pre > code",
    doc: doc({
      type: "codeBlock",
      attrs: { language: null },
      content: [
        t(
          "export function Button({ variant = 'default' }) {\n  return <button className={cn(buttonVariants({ variant }))} />\n}",
        ),
      ],
    }),
  },
  {
    name: "img",
    label: "img + figcaption",
    doc: doc({
      type: "image",
      attrs: { src: KEY, alt: "Placeholder image", width: 1316, height: 480, decorative: false },
    }),
    after: <div data-figma-part="figcaption" className="mt-space-2 h-4 w-[323px]" />,
  },
];

const cardDoc = doc(
  { type: "heading", attrs: { level: 2 }, content: [t("Key contributions")] },
  {
    type: "bulletList",
    content: list("Design reusable component systems", "Review code and mentor the team"),
  },
  {
    type: "paragraph",
    content: [
      t("Shipped the "),
      { type: "text", text: "design system", marks: [{ type: "bold" }] },
      t("."),
    ],
  },
);

const h2 = (text: string): RichTextBlock => ({
  type: "heading",
  attrs: { level: 2 },
  content: [t(text)],
});
const p = (text: string): RichTextBlock => ({ type: "paragraph", content: [t(text)] });
const pageDoc = doc(
  h2("What this page covers"),
  p(
    "Placeholder text — replace it with your own policy before publishing. This is not legal advice.",
  ),
  h2("Information I collect"),
  {
    type: "bulletList",
    content: list(
      "Messages you send through the contact form (name, email, message)",
      "Anonymous usage analytics (pages visited, device type)",
      "No cookies for advertising",
    ),
  },
  h2("How it’s used"),
  p(
    "Your message is only used to reply to you. Analytics help me understand which pages are useful. Nothing is sold or shared with third parties.",
  ),
  h2("Your choices"),
  p("Email hello@alexrivera.dev to see, correct or delete anything you’ve sent."),
);

export function RichTextContentEntry() {
  return (
    <div className="flex flex-col items-start gap-space-6">
      <div
        data-figma="rich-text-content"
        className="flex w-[896px] flex-col gap-[22px] bg-background p-space-8"
      >
        <p className="text-caption leading-4 text-muted-foreground">
          Every element the rich text editor can output, mapped to site styles. Used in Experience
          details, project pages and blog posts.
        </p>
        {rows.map((row) => (
          <div
            key={row.name}
            data-figma-row={row.name}
            className="flex w-full items-start gap-space-6"
          >
            <p className="w-[150px] shrink-0 text-mono-xsmall leading-[14px] text-muted-foreground">
              {row.label}
            </p>
            <div className="min-w-px flex-1">
              <RichTextContent doc={row.doc} variant="article" mediaBaseUrl={MEDIA_BASE} />
              {row.after}
            </div>
          </div>
        ))}
      </div>
      <div data-figma="rich-text-content-card" className="w-[718px]">
        <RichTextContent doc={cardDoc} variant="card" />
      </div>
      <div data-figma="rich-text-content-page" className="w-[830px] bg-background">
        <RichTextContent doc={pageDoc} variant="page" />
      </div>
    </div>
  );
}
