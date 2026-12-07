import { usePathname } from "next/navigation";
import { create } from "zustand";
import type { MobileTrailingAction } from "../lib/admin-nav";

/**
 * A page's live override of the mobile Detail app bar's trailing action (EXP-052): the route config
 * (`mobileTrailingForPath`) gives the icon and label at render time, and an editor fills in what only it knows
 * (the eye button's public URL once the role is live). The override is keyed by the page's pathname: on any other
 * route it reads as null, so a page that is leaving cannot lend its action to the next one (its cleanup runs after
 * the next route has rendered), and a late cleanup does not clear the next page's override.
 */
type MobileAppBarState = {
  path: string | null;
  trailing: Partial<MobileTrailingAction> | null;
  /** The search icon's override (BLG-050: what it does and whether the page's search is open). */
  search: Partial<MobileTrailingAction> | null;
  setTrailing: (path: string, trailing: Partial<MobileTrailingAction>) => void;
  setSearch: (path: string, search: Partial<MobileTrailingAction>) => void;
  clearTrailing: (path?: string) => void;
};

const store = create<MobileAppBarState>((set) => ({
  path: null,
  trailing: null,
  search: null,
  // One route owns the overrides: setting one for another route drops the other route's.
  setTrailing: (path, trailing) =>
    set((s) => ({ path, trailing, search: s.path === path ? s.search : null })),
  setSearch: (path, search) =>
    set((s) => ({ path, search, trailing: s.path === path ? s.trailing : null })),
  clearTrailing: (path) =>
    set((s) =>
      path === undefined || s.path === path ? { path: null, trailing: null, search: null } : s,
    ),
}));

function useMobileAppBarState<T>(selector: (state: MobileAppBarState) => T): T {
  const pathname = usePathname();
  return store((s) => selector(s.path === pathname ? s : { ...s, trailing: null, search: null }));
}

/** The store, read through the current pathname (`trailing` is null unless it was set for this route). */
export const useMobileAppBar = Object.assign(useMobileAppBarState, {
  getState: store.getState,
  setState: store.setState,
});
