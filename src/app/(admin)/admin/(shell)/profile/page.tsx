import { requireAdminPage } from "@/features/admin-shell";
import { readAdminProfile } from "@/features/profile";
import { ProfileEditor } from "@/features/profile/client";
import { getSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";
import type { ThemeAccent } from "@/shared/lib/theme";

/**
 * Authenticated `/admin/profile` editor (`PRO-020..PRO-027`): uncached draft/published state,
 * R2 image/PDF uploads, 64 React Bits cover backgrounds picker, sticky live Hero & SEO previews.
 */
export default async function AdminProfilePage() {
  await requireAdminPage("/admin/profile");
  const [initialState, settings] = await Promise.all([
    readAdminProfile(getDb()),
    getSiteSettings(),
  ]);
  const siteHost = new URL(getEnv().NEXT_PUBLIC_SITE_URL).host;

  return (
    <ProfileEditor
      initialState={initialState}
      siteHost={siteHost}
      accent={settings.accent as ThemeAccent}
    />
  );
}
