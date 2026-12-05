import { ADMIN_JUMP_TARGETS, type AdminJumpTarget } from "./admin-nav";

/**
 * Recently visited admin pages for the topbar Search Card (ADM-026): a per-browser UI preference kept in
 * localStorage (like the sidebar cookie, ADM-019, it is not a database setting). Only built admin destinations
 * (ADMIN_JUMP_TARGETS) are stored, newest first, by href.
 */
export const RECENT_PAGES_KEY = "plinth-admin-recent";
export const MAX_RECENT_PAGES = 8;

const KNOWN = new Set(ADMIN_JUMP_TARGETS.map((t) => t.href));

/** The destination a path belongs to: the exact page, or the page a child route sits under (`/admin` only exactly). */
export function destinationForPath(pathname: string): AdminJumpTarget | undefined {
  if (pathname === "/admin") return ADMIN_JUMP_TARGETS.find((t) => t.href === "/admin");
  return ADMIN_JUMP_TARGETS.find(
    (t) => t.href !== "/admin" && (pathname === t.href || pathname.startsWith(`${t.href}/`)),
  );
}

/** Reads the stored list; anything malformed, unknown or repeated is dropped. */
export function parseRecentPages(raw: string | null): string[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const href of value) {
    if (typeof href === "string" && KNOWN.has(href) && !out.includes(href)) out.push(href);
    if (out.length === MAX_RECENT_PAGES) break;
  }
  return out;
}

/** The list after a visit: the page moves to the front, the oldest falls off past the cap. */
export function withVisit(list: readonly string[], href: string): string[] {
  if (!KNOWN.has(href)) return [...list];
  return [href, ...list.filter((h) => h !== href)].slice(0, MAX_RECENT_PAGES);
}

export function readRecentPages(storage: Pick<Storage, "getItem"> | undefined): string[] {
  try {
    return parseRecentPages(storage?.getItem(RECENT_PAGES_KEY) ?? null);
  } catch {
    return [];
  }
}

export function writeRecentPages(
  storage: Pick<Storage, "setItem"> | undefined,
  list: readonly string[],
): void {
  try {
    storage?.setItem(RECENT_PAGES_KEY, JSON.stringify(list));
  } catch {
    // storage full or blocked (private mode): the list just is not kept
  }
}
