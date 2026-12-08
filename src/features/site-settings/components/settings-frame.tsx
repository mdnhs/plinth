// client: Settings screen frame combining scroll-spy sub-nav and independently saved cards
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useScrollSpy } from "@/shared/lib/use-scroll-spy";
import type { SiteSettings } from "../schemas/settings";
import { AccountCard, type AdminSessionItem } from "./account-card";
import type { SecurityState } from "./second-factors";
import { GeneralCard } from "./general-card";
import { SeoSharingCard } from "./seo-sharing-card";
import { StorageCard } from "./storage-card";

const BASE_SECTIONS = [
  { id: "general", label: "General" },
  { id: "seo", label: "SEO & sharing" },
  { id: "account", label: "Account & security" },
  { id: "storage", label: "Storage" },
] as const;
/** The Messages slice's cards (`#contact`, MSG-062): between SEO & sharing and Account & security (`99:3563`). */
const CONTACT_SECTION = { id: "contact", label: "Contact form" } as const;
const WITH_CONTACT = [
  BASE_SECTIONS[0],
  BASE_SECTIONS[1],
  CONTACT_SECTION,
  BASE_SECTIONS[2],
  BASE_SECTIONS[3],
];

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
};

/**
 * Authenticated `/admin/settings` screen (`SET-020..044`, `AUTH-035..042`, Figma `99:3409`):
 * sticky scroll-spy sub-navigation on desktop + General, SEO & sharing, Contact form (the `contact` slot, MSG-062),
 * Account & security, and Storage cards.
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
}: SettingsFrameProps) {
  const [settings, setSettings] = useState<SiteSettings>(initialSettings);
  const SECTIONS = contact ? WITH_CONTACT : BASE_SECTIONS;
  const { activeId } = useScrollSpy(SECTIONS.map((s) => s.id));
  const currentId = activeId || "general";

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView();
  }, []);

  return (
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
                data-section={item.id}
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
        </div>
      </div>
    </div>
  );
}
