import { registerUploadKeyReferenceSource } from "@/features/storage";
import { registerProfileOverview } from "./server/overview";
import { profileReferencesUploadKey } from "./server/queries";

registerProfileOverview();
registerUploadKeyReferenceSource("profile", profileReferencesUploadKey);

export {
  mediaProcessInputSchema,
  profileDiscardInputSchema,
  profileEditableSchema,
  profileVersionedInputSchema,
  socialLinkSchema,
  socialPlatforms,
  type AdminProfileState,
  type MediaProcessInput,
  type MediaVariantOutput,
  type ProfileEditable,
  type ProfileVersionedInput,
  type PublicProfilePayload,
  type PublishedProfile,
} from "./schemas/profile";
export {
  emptyProfileEditable,
  isUploadKeyReferenced,
  profileReferencesUploadKey,
  readAdminProfile,
  readPublishedProfile,
  registerCurrentRoleProvider,
  registerHeroProofStat,
  resolveCurrentCompany,
  resolveHeroProofStats,
  type HeroProofStat,
  resolvePublicMediaUrl,
  toPublicProfilePayload,
} from "./server/queries";
export {
  discardProfileDraft,
  getHeroProofStats,
  getPublishedProfile,
  publishProfile,
  saveProfileDraft,
  type ProfileServiceDeps,
} from "./server/service";
export {
  InvalidMediaError,
  MIN_AVATAR_DIMENSION,
  detectMagicBytes,
  MAX_AVATAR_INPUT_PIXELS,
  processUploadedProfileMedia,
  type ProcessProfileMediaDeps,
  type ProcessProfileMediaResult,
} from "./server/media";
export { registerProfileOverview } from "./server/overview";
export {
  PUBLIC_PROFILE_CACHE_CONTROL,
  adminProfileRoutes,
  publicProfileRoutes,
  type ProfileDeps,
} from "./api/profile-routes";
export { HeroSection, type HeroSectionProps } from "./components/hero-section";
export { HomeTopBar, type HomeTopBarProps } from "./components/home-top-bar";
export { navbarShortName, toNavbarProfile } from "./components/navbar-profile";
export { ownerIdentity, type OwnerIdentity } from "./lib/owner-identity";
export { HeroEmptyState, type HeroEmptyStateProps } from "./components/hero-empty-state";
export { ProfileStatusPill, resolveStatusBadgeText } from "./components/profile-status-pill";
export { SOCIAL_PLATFORM_META } from "./components/social-meta";
