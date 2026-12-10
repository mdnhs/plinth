// Client-safe barrel of the site settings feature: the card shell other features' Settings cards use, the shared
// settings version of the Settings screen (slot cards that write the settings row, GHB-044) and the pure username
// rule (no server code).
export { SettingsCard } from "./components/settings-card-shell";
export { useSettingsSync, type SettingsSync } from "./components/settings-sync";
export { githubUsername } from "./schemas/settings";
