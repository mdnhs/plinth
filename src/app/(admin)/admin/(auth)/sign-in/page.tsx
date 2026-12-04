import { requireSignInPage, safeAdminNext } from "@/features/admin-shell";
import { SignInForm } from "@/features/auth";
import { getPublishedProfile } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

// Reads searchParams per request (`next`, `reason`), so this page is never an instant navigation.
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminSignInPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireSignInPage();
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const rawReason = Array.isArray(params.reason) ? params.reason[0] : params.reason;
  const nextPath = safeAdminNext(rawNext);
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  const siteDomain = new URL(getEnv().NEXT_PUBLIC_SITE_URL).host;
  const ownerName = profile.version > 0 && profile.fullName ? profile.fullName : settings.title;
  const ownerAvatar = profile.avatarUrl
    ? { src: profile.avatarUrl, width: 128, height: 128, alt: ownerName }
    : undefined;

  return (
    <SignInForm
      ownerName={ownerName}
      ownerAvatar={ownerAvatar}
      siteDomain={siteDomain}
      nextPath={nextPath}
      expired={rawReason === "expired"}
    />
  );
}

