import { Suspense } from "react";
import type { MessageSource } from "@/server/db/schema";
import { letsTalkParts } from "../../lib/visibility";
import type { LetsTalkContent as Content } from "../../schemas/contact-settings";
import { ConnectLinks } from "./connect-links";
import { DirectInbox } from "./direct-inbox";
import { LetsTalkForm, LetsTalkFormFallback } from "./lets-talk-form";

export type LetsTalkContentProps = {
  content: Content;
  /** Where a sent form says it came from (`section` on `/`, `page` on `/contact`). */
  source: MessageSource;
  /** The id of the rendered email (Copy selects it when the clipboard is refused). */
  anchorId: string;
};

/**
 * The Let's Talk content (MSG-071, Figma `36:235`: padding-top 32, gap 28), shared by the home section and the Contact
 * page: the blocks MSG-011 allows (Direct inbox, the separator, the form, Connect). A server component; the form and
 * Copy are the only client islands. The form reads `?step` in the browser, so it sits in a Suspense boundary whose
 * fallback is the same form, disabled (the page stays static, MSG-074).
 */
export function LetsTalkContent({ content, source, anchorId }: LetsTalkContentProps) {
  const parts = letsTalkParts(content);
  return (
    <div data-slot="lets-talk-content" className="flex w-full flex-col gap-space-7 pt-space-8">
      {parts.directInbox && content.email ? (
        <DirectInbox
          content={{ ...content, email: content.email }}
          availability={parts.availability}
          emailId={`${anchorId}-email`}
        />
      ) : null}
      {parts.separator ? (
        <div aria-hidden="true" data-slot="lets-talk-separator" className="h-px w-full bg-border" />
      ) : null}
      {parts.form ? (
        <Suspense fallback={<LetsTalkFormFallback source={source} email={content.email} />}>
          <LetsTalkForm source={source} email={content.email} />
        </Suspense>
      ) : null}
      {parts.connect ? <ConnectLinks socials={content.socials} /> : null}
    </div>
  );
}
