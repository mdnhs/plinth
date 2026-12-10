// client: Settings screen frame combining scroll-spy sub-nav and independently saved cards
"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useScrollSpy } from "@/shared/lib/use-scroll-spy";
import type { SiteSettings } from "../schemas/settings";
import { AccountCard, type AdminSessionItem } from "./account-card";
import { AppearanceCard } from "./appearance-card";
import type { SecurityState } from "./second-factors";
import { GeneralCard } from "./general-card";
import { SeoSharingCard } from "./seo-sharing-card";
import { SettingsSyncContext, type SettingsSync } from "./settings-sync";
import { StorageCard } from "./storage-card";

const BASE_SECTIONS = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "seo", label: "SEO & sharing" },
  { id: "account", label: "Account & security" },
  { id: "storage", label: "Storage" },
] as const;
/** The Messages slice's cards (`#contact`, MSG-062): between SEO & sharing and Account & security (`99:3563`). */
const CONTACT_SECTION = { id: "contact", label: "Contact form" } as const;
/** The GitHub slice's card (`#github`, GHB-040): after Storage (OD-261). */
const GITHUB_SECTION = { id: "github", label: "GitHub" } as const;

function sectionsFor(withContact: boolean, withGithub: boolean) {
  const [general, appearance, seo, account, storage] = BASE_SECTIONS;
  return [
    general,
    appearance,
    seo,
    ...(withContact ? [CONTACT_SECTION] : []),
    account,
    storage,
    ...(withGithub ? [GITHUB_SECTION] : []),
  ];
}

export type SettingsFrameProps = {
  initialSettings: SiteSettings;
  siteDomain: string;
  secretConfigured: boolean;
  corsRuleJson: string;
  account: { email: string; passwordUpdatedAt: string | null };
  initialSessions: AdminSessionItem[];
  /** The owner's second factors at render time (AUTH-057). */
  secondFactors: SecurityState;
  /** The Contact form cards (the Messages slice, MSG-062..MSG-064), rendered after SEO & sharing. */
  contact?: ReactNode;
  /** The GitHub card (the GitHub slice, GHB-040), rendered after Storage; it shares the settings version. */
  github?: ReactNode;
};

/**
 * Authenticated `/admin/settings` screen (`SET-020..044`, `AUTH-035..042`, Figma `99:3409`):
 * sticky scroll-spy sub-navigation on desktop + General, Appearance (SET-050, OD-71), SEO & sharing, Contact form (the `contact` slot, MSG-062),
 * Account & security, Storage and GitHub (the `github` slot, GHB-040) cards.
 */
export function SettingsFrame({
  initialSettings,
  siteDomain,
  secretConfigured,
  corsRuleJson,
  account,
  initialSessions,
  secondFactors,
  contact,
  github,
}: SettingsFrameProps) {
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const SECTIONS = sectionsFor(Boolean(contact), Boolean(github));
  // A slot card that writes the settings row through its own route settles the new version here (GHB-044).
  const settle = useCallback<SettingsSync["settle"]>(({ version, githubUsername }) => {
    setSettings((prev) => ({
      ...prev,
      version,
      github:
        githubUsername === undefined ? prev.github : { ...prev.github, username: githubUsername },
    }));
  }, []);
  const settingsSync = useMemo<SettingsSync>(
    () => ({ version: settings.version, settle }),
    [settings.version, settle],
  );
  const { activeId } = useScrollSpy(SECTIONS.map((s) => s.id));
  const currentId = activeId || "general";

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView();
  }, []);

  return (
    <SettingsSyncContext.Provider value={settingsSync}>
      <div className="flex flex-col gap-space-6">
        <div className="flex flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Settings</h1>
          <p className="text-body-small text-muted-foreground">
            Site-wide options. Each section saves on its own.
          </p>
        </div>

        <div className="grid items-start gap-space-8 lg:grid-cols-[200px_minmax(0,1fr)]">
          <nav
            aria-label="Settings sections"
            data-slot="settings-subnav"
            className="sticky top-[88px] hidden flex-col gap-space-0-5 lg:flex"
          >
            {SECTIONS.map((item) => {
              const active = currentId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={active ? "location" : undefined}
                  data-slot="settings-subnav-item"
                  data-subnav={item.id}
                  // Figma `99:3558`: Sub items padding 8/12, radius md; rest Label/Nav (20 line) `muted-foreground`,
                  // current `muted` with Label/Strong `foreground` (19 line), 2 apart.
                  className={[
                    "rounded-md px-space-3 py-space-2 whitespace-nowrap outline-none focus-visible:ring-focus",
                    active
                      ? "bg-muted text-label-strong leading-[19px] text-foreground"
                      : "text-label-nav leading-5 text-muted-foreground hover:bg-surface-subtle hover:text-foreground",
                  ].join(" ")}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex min-w-px flex-col gap-space-6">
            <GeneralCard settings={settings} siteDomain={siteDomain} onSaved={setSettings} />
            <AppearanceCard settings={settings} onSaved={setSettings} />
            <SeoSharingCard settings={settings} siteDomain={siteDomain} onSaved={setSettings} />
            {contact}
            <AccountCard
              email={account.email}
              passwordUpdatedAt={account.passwordUpdatedAt}
              initialSessions={initialSessions}
              initialSecondFactors={secondFactors}
            />
            <StorageCard
              settings={settings}
              secretConfiguredInitial={secretConfigured}
              corsRuleJson={corsRuleJson}
              onSaved={setSettings}
            />
            {github}
          </div>
        </div>
      </div>
    </SettingsSyncContext.Provider>
  );
}
