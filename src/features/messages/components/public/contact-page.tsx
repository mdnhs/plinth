import Link from "next/link";
import { RevealWords } from "@/shared/ui/reveal-words";
import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import type { ContactPageView } from "../../schemas/contact-settings";
import { LetsTalkContent } from "./lets-talk-content";

/** The page title when the owner left it empty (a fixed UI fallback, MSG-080). */
export const CONTACT_PAGE_FALLBACK_TITLE = "Let’s talk";

/**
 * The Contact page body (MSG-081, Figma 1920 `2022:1601`, 1440 `2022:2913`, 768 `2022:4219`, 390 `2022:5477`): the page
 * header (`2022:1616`: padding 40/32/32, gap 18: "← Home" Mono/Small `muted-foreground`, the title Heading/H1, the
 * intro Body/Large `foreground-secondary`), a hatch divider, the Let's Talk content row with `id="contact"` (the form
 * sends `source = page`), and, only when the body has text, a hatch divider and the "Good to know" body row
 * (`2022:1627`: padding 40/32/48, the article rich-text look). The navbar row and the footer come from the route.
 */
export function ContactPage({ page }: { page: ContactPageView }) {
  const hasBody = Boolean(page.body && page.bodyText.trim());
  return (
    <>
      {/* No bottom rule: the hatch row follows the 200px header directly (`2022:2928`). */}
      <PageRow
        slot="contact-page-header"
        className="flex flex-col items-start gap-[18px] px-space-5 pt-space-10 pb-space-8 md:px-space-8"
      >
        <Link
          href="/"
          data-slot="contact-page-home"
          className="relative rounded-xs text-mono-small text-muted-foreground outline-none after:absolute after:-inset-y-3.5 after:inset-x-0 hover:text-foreground focus-visible:ring-focus"
        >
          ← Home
        </Link>
        <h1
          data-slot="contact-page-title"
          className="w-full text-heading-h2 break-words text-foreground md:text-heading-h1"
        >
          <RevealWords delay={0.1}>{page.title || CONTACT_PAGE_FALLBACK_TITLE}</RevealWords>
        </h1>
        {page.intro ? (
          <p
            data-slot="contact-page-intro"
            className="w-full text-body-large text-foreground-secondary"
          >
            {page.intro}
          </p>
        ) : null}
      </PageRow>
      <HatchRow slot="contact-page-divider" />
      <section id="contact" className="scroll-mt-14">
        <PageRow slot="contact-page-content" className="px-space-5 pb-space-12 md:px-space-8">
          <LetsTalkContent content={page.content} source="page" anchorId="contact-page" />
        </PageRow>
      </section>
      {hasBody && page.body ? (
        <>
          <HatchRow slot="contact-page-body-divider" />
          <PageRow
            slot="contact-page-body"
            className="px-space-5 pt-space-10 pb-space-12 md:px-space-8"
          >
            {/* The drawn body sets its list 16 below a heading (`2022:2941`: h2 at 0, ul at 40), 4 more than the
                article look's 12 gap. */}
            <div className="[&_h2+*]:mt-1">
              <RichTextContent doc={page.body} variant="article" />
            </div>
          </PageRow>
        </>
      ) : null}
      <HatchRow slot="contact-page-footer-divider" />
    </>
  );
}
