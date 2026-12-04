import type { ImageSource } from "@/shared/lib/image-source";
import type { PublishedProfile } from "../schemas/profile";

export type OwnerIdentity = { name: string; avatar?: ImageSource };

/**
 * The one source of the owner's name and photo across the admin (`PRO-042`, `OD-52`): the sign-in card, the sidebar
 * account row, the mobile app bar and the Overview greeting all take it from here, and the public hero reads the
 * same published profile. With nothing published: the site title and no photo (initials).
 */
export function ownerIdentity(
  profile: Pick<PublishedProfile, "fullName" | "avatarUrl"> | null,
  siteTitle: string,
): OwnerIdentity {
  const name = profile?.fullName.trim() || siteTitle;
  const avatar = profile?.avatarUrl
    ? { src: profile.avatarUrl, width: 128, height: 128, alt: name }
    : undefined;
  return { name, avatar };
}
