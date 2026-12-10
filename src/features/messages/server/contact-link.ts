import { getHomepageLayout, type HomepageLayout } from "@/features/sections";
import { hasLetsTalkContent } from "../lib/visibility";
import type { ContactPageView } from "../schemas/contact-settings";
import { getContactPage } from "./settings";

/** True while `/contact` renders (MSG-080): the page is switched on and the Let's Talk content has a part (MSG-011). */
export function contactPagePublic(page: ContactPageView): boolean {
  return page.visible && hasLetsTalkContent(page.content);
}

/**
 * Where the site's Contact links point (MSG-042, PGS-064, OD-255): `/contact` while the Contact page is public,
 * `/#contact` while only the home section renders (the layout shows `contact` and MSG-011 has content), else null
 * (every Contact link is left out).
 */
export function contactHrefOf(page: ContactPageView, layout: HomepageLayout): string | null {
  if (contactPagePublic(page)) return "/contact";
  const entry = layout.sections.find((section) => section.type === "contact");
  if (entry?.visible && hasLetsTalkContent(page.content)) return "/#contact";
  return null;
}

export type ContactLinkDeps = {
  /** The Contact page view (default: the cached read tagged `contact`, `site-settings`, `profile`). */
  readContactPage?: () => Promise<ContactPageView>;
  /** The homepage layout (default: the cached read tagged `homepage-layout`). */
  readLayout?: () => Promise<HomepageLayout>;
};

/**
 * The contact link provider (MSG-042). Its reads are the cached tagged reads, so a cached consumer (the footer)
 * picks up their tags. Registered with the Pages lane's `registerContactLink` once that barrel exists (Task 6,
 * integration); until then it is exported for its unit test.
 */
export async function contactHref(deps: ContactLinkDeps = {}): Promise<string | null> {
  const [page, layout] = await Promise.all([
    (deps.readContactPage ?? getContactPage)(),
    (deps.readLayout ?? getHomepageLayout)(),
  ]);
  return contactHrefOf(page, layout);
}
