import { navbarSectionsOf, type RenderedSection } from "@/features/sections";
import { copyrightLine, wordmarkLines } from "../lib/format";
import { PAGE_PATHS, type AdminFooter, type FooterLink, type FooterView } from "../schemas/pages";

/** Fixed interface labels of the footer links (UI copy, like the navbar's "Resume"). */
const LABELS = {
  about: "About",
  contact: "Contact",
  license: "License",
  privacy: "Privacy Policy",
  terms: "Terms",
} as const;

export type FooterViewInput = {
  footer: Pick<AdminFooter, "wordmark" | "copyrightHolder" | "licenseLabel" | "licenseUrl">;
  /** The published profile's full name, or null without a published profile. */
  fullName: string | null;
  siteTitle: string;
  /** The home sections `/` renders, in layout order (PGS-063). */
  sections: readonly RenderedSection[];
  /** Whether each content page is public (PGS-008). */
  public: { about: boolean; privacy: boolean; terms: boolean };
  /** The contact link provider's href (PGS-064), or null. */
  contactHref: string | null;
  /** The current UTC year (PGS-065). */
  year: number;
};

/**
 * The footer view (PGS-060..PGS-065), pure: the wordmark lines (OD-214), the section menu (the rendered sections with
 * their navbar labels, then About while public, then Contact while a provider answers, OD-215, OD-224), the copyright
 * (override, else the full name, else the site title) and the legal links in drawn order (License while a URL is set,
 * Privacy Policy and Terms while public, OD-216).
 */
export function buildFooterView(input: FooterViewInput): FooterView {
  // The navbar's items (TST-027): a section with `inNav: false` (Testimonials) renders on `/` but has no menu link.
  // Contact comes only from the contact link provider, once and last (PGS-064, the drawn menu `63:1094`): a rendered
  // `contact` home section (OD-75 (b), the Messages lane's Let's Talk) or a section at the provider's own anchor is
  // left out of the section links, so the menu never lists Contact twice.
  const links: FooterLink[] = navbarSectionsOf(input.sections)
    .filter(
      (section) => (section.id as string) !== "contact" && `/#${section.id}` !== input.contactHref,
    )
    .map((section) => ({ id: section.id, label: section.label, href: `/#${section.id}` }));
  if (input.public.about) links.push({ id: "about", label: LABELS.about, href: PAGE_PATHS.about });
  if (input.contactHref) {
    links.push({ id: "contact", label: LABELS.contact, href: input.contactHref });
  }
  const legal: FooterLink[] = [];
  if (input.footer.licenseUrl) {
    legal.push({
      id: "license",
      label: input.footer.licenseLabel?.trim() || LABELS.license,
      href: input.footer.licenseUrl,
    });
  }
  if (input.public.privacy) {
    legal.push({ id: "privacy", label: LABELS.privacy, href: PAGE_PATHS.privacy });
  }
  if (input.public.terms) legal.push({ id: "terms", label: LABELS.terms, href: PAGE_PATHS.terms });
  const holder =
    input.footer.copyrightHolder?.trim() || input.fullName?.trim() || input.siteTitle.trim();
  return {
    wordmark: wordmarkLines(input.footer.wordmark, input.fullName, input.siteTitle),
    links,
    copyright: copyrightLine(holder, input.year),
    legal,
  };
}
