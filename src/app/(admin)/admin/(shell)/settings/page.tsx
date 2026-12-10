import { headers } from "next/headers";
import { requireAdminPage } from "@/features/admin-shell";
import { getAuth, readOwnerSecondFactors, readOwnerSecuritySummary } from "@/features/auth";
import { readGithubAdminView } from "@/features/github";
import { GithubCard } from "@/features/github/client";
import { readContactSettings } from "@/features/messages";
import { ContactSettingsSection } from "@/features/messages/client";
import { listSecretStatus, readSiteSettings, SettingsFrame } from "@/features/site-settings";
import { buildCorsRule } from "@/features/storage";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export default async function AdminSettingsPage() {
  const owner = await requireAdminPage("/admin/settings");
  const requestHeaders = await headers();
  const db = getDb();
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;

  const [settings, secrets, security, secondFactors, contactSettings, githubView] =
    await Promise.all([
      readSiteSettings(db),
      listSecretStatus({ db }),
      readOwnerSecuritySummary(db, getAuth(), requestHeaders, owner.id, owner.email),
      readOwnerSecondFactors(db, owner.id),
      readContactSettings({ db }),
      // The write-only token status only (configured, updatedAt, unreadable): never the value (GHB-020, GHB-030).
      readGithubAdminView({ db }),
    ]);

  const secretConfigured =
    secrets.find((item) => item.key === "storage.r2.secretAccessKey")?.configured ?? false;

  return (
    <SettingsFrame
      initialSettings={settings}
      siteDomain={new URL(siteUrl).host}
      secretConfigured={secretConfigured}
      corsRuleJson={JSON.stringify(buildCorsRule(siteUrl), null, 2)}
      account={{ email: security.email, passwordUpdatedAt: security.passwordUpdatedAt }}
      initialSessions={security.sessions}
      secondFactors={secondFactors}
      contact={
        <ContactSettingsSection initial={contactSettings} siteHost={new URL(siteUrl).host} />
      }
      github={<GithubCard initial={githubView} />}
    />
  );
}
