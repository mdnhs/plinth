import { unstable_rethrow } from "next/navigation";

/** Answers the href of the site's contact target (`"/#contact"` or a contact page), or null while there is none. */
export type ContactLinkProvider = () => Promise<string | null>;

let provider: ContactLinkProvider | null = null;

/**
 * Registers (or with `null` removes) the contact link provider (PGS-064). The contact lane registers it; until then
 * the footer's "Contact", the 404's and About's "Contact me" are left out (OD-109). The provider's reads should be
 * cached and tagged, so the footer read (which calls it inside its cache scope) picks up its tags.
 */
export function registerContactLink(next: ContactLinkProvider | null): void {
  provider = next;
}

/**
 * The contact href (PGS-064), or null without a provider. A failing provider is logged and counts as none; a Next
 * prerender abort propagates (as SEO-032).
 */
export async function getContactHref(): Promise<string | null> {
  if (!provider) return null;
  try {
    const href = await provider();
    return typeof href === "string" && href.trim() !== "" ? href : null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("contact link provider failed, the contact link is left out:", error);
    return null;
  }
}
