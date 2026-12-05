/**
 * Desktop sidebar collapse state (ADM-018, ADM-019, OD-123). The choice lives in a browser cookie scoped to
 * `/admin`, so the server layout renders the right width on the first paint (no flash on reload). It is a UI
 * preference, not a setting: nothing is stored in the database.
 */
export const ADMIN_SIDEBAR_COOKIE = "plinth-admin-sidebar";

/** One year, refreshed on every toggle. */
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

/** Exact allow-list match: only `collapsed` collapses; anything else (missing, tampered) is the Figma default. */
export function parseSidebarCollapsed(raw: string | undefined | null): boolean {
  return raw === "collapsed";
}

/** The `document.cookie` string that stores the choice. */
export function sidebarCookieString(collapsed: boolean, secure: boolean): string {
  return [
    `${ADMIN_SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "expanded"}`,
    "path=/admin",
    `max-age=${MAX_AGE_SECONDS}`,
    "samesite=lax",
    ...(secure ? ["secure"] : []),
  ].join("; ");
}
