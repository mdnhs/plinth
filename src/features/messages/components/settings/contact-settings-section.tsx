// client: holds the contact settings and their one version for both cards' saves
"use client";

import { useCallback, useRef, useState } from "react";
import { adminFetch, type AdminFetchResult } from "@/features/admin-shell/client";
import type { ContactSettings, ContactSettingsPatch } from "../../schemas/contact-settings";
import { ContactFormCard } from "./contact-form-card";
import { ContactPageCard } from "./contact-page-card";

type SettingsAnswer = { settings: ContactSettings };

/** A partial save with the current version (MSG-008); the answer replaces the shared settings. */
export type SaveContactSettings = (
  patch: ContactSettingsPatch,
) => Promise<AdminFetchResult<SettingsAnswer>>;

export type ContactSettingsSectionProps = {
  initial: ContactSettings;
  /** The public site host, for the page card's share preview line. */
  siteHost: string;
};

/**
 * Settings › Contact form (`#contact`, MSG-062..MSG-064): the "Contact form" card (`99:3684`) and the undrawn "Let's
 * Talk & contact page" card (OD-241). Both save partial patches of the one `contact_settings` row, so they share its
 * version: each answer is taken as the new truth, and a 409 reads the row again.
 */
export function ContactSettingsSection({ initial, siteHost }: ContactSettingsSectionProps) {
  const [settings, setSettings] = useState(initial);
  const version = useRef(initial.version);

  const take = useCallback((next: ContactSettings) => {
    version.current = Math.max(version.current, next.version);
    setSettings(next);
  }, []);

  const save = useCallback<SaveContactSettings>(
    async (patch) => {
      const res = await adminFetch<SettingsAnswer>("/api/admin/contact-settings", {
        method: "PUT",
        json: { settings: patch, version: version.current },
      });
      if (res.ok) take(res.data.settings);
      return res;
    },
    [take],
  );

  const reload = useCallback(async () => {
    const res = await adminFetch<SettingsAnswer>("/api/admin/contact-settings");
    if (!res.ok) return null;
    version.current = res.data.settings.version;
    setSettings(res.data.settings);
    return res.data.settings;
  }, []);

  return (
    <>
      <ContactFormCard settings={settings} save={save} reload={reload} />
      <ContactPageCard settings={settings} save={save} reload={reload} siteHost={siteHost} />
    </>
  );
}
