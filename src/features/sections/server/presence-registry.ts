import { unstable_rethrow } from "next/navigation";
import { navLabelOf, SECTION_META } from "../lib/section-meta";
import type { HomepageLayout, SectionType } from "../schemas/sections";
import { getHomepageLayout } from "./service";

/** True while the section has public content (its slice's visibility rule); must read through cached queries. */
export type SectionPresenceProvider = () => Promise<boolean>;

/** One home section the page renders: its anchor id (`/#<id>`) and its navbar label. */
export type RenderedSection = { id: SectionType; label: string };

export type RenderedSectionsDeps = {
  /** The homepage layout (default: the cached, `homepage-layout`-tagged read). */
  readLayout?: () => Promise<HomepageLayout>;
};

const providers = new Map<SectionType, SectionPresenceProvider>();

/**
 * Registers whether a home section has public content (PGS-063). Each content slice registers its own from its
 * visibility module, so the home navbar, the footer menu and About read one list and cannot drift. A section type
 * without a provider is never rendered (its slice has no public section yet).
 */
export function registerSectionPresence(
  type: SectionType,
  provider: SectionPresenceProvider,
): void {
  providers.set(type, provider);
}

/** Test-only: forget registered providers. */
export function clearSectionPresenceForTests(): void {
  providers.clear();
}

async function isPresent(type: SectionType): Promise<boolean> {
  const provider = providers.get(type);
  if (!provider) return false;
  try {
    return await provider();
  } catch (error) {
    // A Next prerender abort is not a read failure: it propagates for React to handle (SEO-032).
    unstable_rethrow(error);
    // One slice's read failure must not break the home page: its section is left out.
    console.error(`section presence for "${type}" failed, the section is left out:`, error);
    return false;
  }
}

/**
 * The home sections that `/` renders (PGS-063): in homepage layout order, shown by the layout and present by their
 * slice's provider, each with its navbar label (`navLabelOf`).
 */
export async function getRenderedSections(
  deps: RenderedSectionsDeps = {},
): Promise<RenderedSection[]> {
  const layout = await (deps.readLayout ?? getHomepageLayout)();
  const visible = layout.sections.filter((section) => section.visible);
  const presence = await Promise.all(visible.map((section) => isPresent(section.type)));
  return visible
    .filter((_, index) => presence[index])
    .map((section) => ({ id: section.type, label: navLabelOf(SECTION_META[section.type]) }));
}
