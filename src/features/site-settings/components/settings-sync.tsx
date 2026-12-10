// client: React context sharing the settings version between the Settings frame and its slot cards
"use client";

import { createContext, useContext } from "react";

/**
 * The settings row's optimistic-lock version as the Settings screen holds it. A slot card that writes the settings
 * row through its own route (the GitHub card, GHB-044) reads the current version here and settles the new one, so
 * the General and SEO cards do not answer a spurious 409 after it saves (and the other way round).
 */
export type SettingsSync = {
  version: number;
  settle: (next: { version: number; githubUsername?: string | null }) => void;
};

export const SettingsSyncContext = createContext<SettingsSync | null>(null);

/** The frame's settings version, or null outside the Settings frame. */
export function useSettingsSync(): SettingsSync | null {
  return useContext(SettingsSyncContext);
}
