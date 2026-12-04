import type { NavbarProfile } from "@/shared/ui/sticky-navbar";
import type { PublishedProfile } from "../schemas/profile";

/** The bar's short brand name (`OD-91`): Figma shows the sample name as "First L." (first word, last word's initial). */
export function navbarShortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] ?? "";
  return `${words[0]} ${words[words.length - 1]!.charAt(0)}.`;
}

/**
 * The navbars' owner from the published profile only (Figma Brand: short name with the 28px photo; the mobile menu
 * header: full name and headline).
 */
export function toNavbarProfile(profile: PublishedProfile): NavbarProfile {
  return {
    name: navbarShortName(profile.fullName),
    fullName: profile.fullName,
    role: profile.headline || undefined,
    avatar: profile.avatarUrl
      ? { src: profile.avatarUrl, width: 128, height: 128, alt: "" }
      : undefined,
  };
}
