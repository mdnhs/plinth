import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

/**
 * About actions (PGS-081, OD-211): Figma `Actions` `2022:1776` (padding-top 8, gap 8, items at the top): "Download
 * resume" (Outline, trailing arrow-right-02; the layer is named "Button / Copy link") opens the published resume PDF in
 * a new tab, shown only when a resume exists; "Contact me" (Ghost, trailing arrow-right-02; layer "Button / Share on
 * LinkedIn") only while the contact link hook answers (PGS-064). Without either, nothing renders.
 */
export function AboutActions({
  resumeHref,
  contactHref,
}: {
  resumeHref: string | null;
  contactHref: string | null;
}) {
  if (!resumeHref && !contactHref) return null;
  return (
    <div data-slot="about-actions" className="flex flex-wrap items-start gap-space-2 pt-space-2">
      {resumeHref ? (
        <Button asChild variant="outline">
          <a href={resumeHref} target="_blank" rel="noopener" data-slot="about-resume">
            Download resume
            <span className="sr-only"> (PDF, opens in a new tab)</span>
            <Icon name="arrow-right-02" size={16} />
          </a>
        </Button>
      ) : null}
      {contactHref ? (
        <Button asChild variant="ghost">
          <Link href={contactHref} data-slot="about-contact">
            Contact me
            <Icon name="arrow-right-02" size={16} />
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
