// client: the topbar Search Card reads and writes localStorage recents as the route changes
"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import {
  SearchCard,
  SearchCardTile,
  type SearchCardChip,
  type SearchCardChipTone,
  type SearchCardItem,
  type SearchCardTone,
} from "@/shared/ui/search-card";
import { ADMIN_JUMP_TARGETS, ADMIN_NAV_GROUPS } from "../lib/admin-nav";
import {
  RECENT_PAGES_KEY,
  destinationForPath,
  parseRecentPages,
  readRecentPages,
  withVisit,
  writeRecentPages,
} from "../lib/recent-pages";

/* tile and chip colours by nav group: the Search Card's own palette (ADM-025, OD-124) */
const TILE_TONE: Record<string, SearchCardTone> = {
  Admin: "blue",
  Content: "violet",
  Inbox: "orange",
  Site: "green",
};
const CHIP_TONE: Record<string, SearchCardChipTone> = {
  Content: "amber",
  Inbox: "pink",
  Site: "green",
};

const chipIdFor = (section: string) => section.toLowerCase();

/** Every built admin destination (the shell nav config), keyed by href (ADM-026). */
const SEARCH_ITEMS: readonly SearchCardItem[] = ADMIN_JUMP_TARGETS.map((target) => ({
  id: target.href,
  title: target.label,
  sub: `${target.section} · ${target.href}`,
  keywords: target.section,
  chipId: target.section === "Admin" ? undefined : chipIdFor(target.section),
  tile: (
    <SearchCardTile tone={TILE_TONE[target.section] ?? "blue"}>
      <Icon name={target.icon} size={20} />
    </SearchCardTile>
  ),
}));

/** The nav groups as category chips (ADM-026). */
const SEARCH_CHIPS: readonly SearchCardChip[] = ADMIN_NAV_GROUPS.map((group) => ({
  id: chipIdFor(group.label),
  label: group.label,
  tone: CHIP_TONE[group.label] ?? "amber",
}));

const BY_HREF = new Map(SEARCH_ITEMS.map((item) => [item.id, item]));

const storage = () => (typeof window === "undefined" ? undefined : window.localStorage);

/* localStorage as an external store, so the list renders from it without an effect setting state */
const listeners = new Set<() => void>();
const NONE: readonly string[] = [];
let cache: { raw: string | null; list: readonly string[] } = { raw: null, list: NONE };

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getSnapshot(): readonly string[] {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(RECENT_PAGES_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw !== cache.raw) cache = { raw, list: parseRecentPages(raw) };
  return cache.list;
}

function setRecent(list: readonly string[]) {
  writeRecentPages(storage(), list);
  listeners.forEach((listener) => listener());
}

/** Recently visited admin pages (localStorage), with the current route recorded as a visit (ADM-026). */
function useRecentPages(pathname: string) {
  const recent = useSyncExternalStore(subscribe, getSnapshot, () => NONE);

  useEffect(() => {
    const visited = destinationForPath(pathname);
    if (visited) setRecent(withVisit(readRecentPages(storage()), visited.href));
  }, [pathname]);

  return {
    recent,
    remove: (href: string) => setRecent(recent.filter((h) => h !== href)),
    clear: () => setRecent([]),
    restore: (hrefs: string[]) =>
      setRecent([...recent, ...hrefs.filter((h) => !recent.includes(h))]),
  };
}

/**
 * The admin topbar's global search (ADM-025..ADM-028, OD-49, OD-124): the Pin UI Search Card over the built admin
 * pages. Selecting a row calls `onNavigate` with its href (the shell routes it through the unsaved-changes guard).
 */
export function AdminSearch({
  pathname,
  onNavigate,
}: {
  /** The current route, recorded as a visit when it is an admin page. */
  pathname: string;
  /** Called with the chosen page's href; without it rows only close the card (the dev gallery). */
  onNavigate?: (href: string) => void;
}) {
  const { recent, remove, clear, restore } = useRecentPages(pathname);
  const recentItems = useMemo(() => recent.flatMap((href) => BY_HREF.get(href) ?? []), [recent]);

  return (
    <SearchCard
      overlay
      appear={false}
      theme="inherit"
      items={SEARCH_ITEMS}
      recent={recentItems}
      chips={SEARCH_CHIPS}
      onSelect={(href) => onNavigate?.(href)}
      onRemoveRecent={remove}
      onClearRecent={clear}
      onRestoreRecent={restore}
      label="Search or jump to admin pages"
      placeholder="Search"
      openPlaceholder="Search or jump to…"
      recentLabel="Recent"
      resultsLabel="Pages"
      emptyRecentText="No recent pages"
      noResultsText={(q) => `No pages match “${q}”`}
      statusText={(n) => (n === 0 ? "No pages found" : `${n} page${n === 1 ? "" : "s"} found`)}
      hint="Arrow keys move, Enter opens the page, Delete removes a recent page, Escape closes."
    />
  );
}
