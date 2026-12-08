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
/**
 * A page that shows a detail screen on its own route (the Messages inbox's `?id`, MSG-066) swaps the bar it would get
 * (Root on `/admin/messages`) for a Detail bar: title, Back (handled by the page) and one trailing action; the tab bar
 * can hide (`109:5263` draws none).
 */
export type MobileDetailBar = {
  title: string;
  onBack: () => void;
  trailing: MobileTrailingAction;
  hideTabBar?: boolean;
};

type MobileAppBarState = {
  path: string | null;
  trailing: Partial<MobileTrailingAction> | null;
  detailPath: string | null;
  detail: MobileDetailBar | null;
  setTrailing: (path: string, trailing: Partial<MobileTrailingAction>) => void;
  clearTrailing: (path?: string) => void;
  setDetail: (path: string, detail: MobileDetailBar) => void;
  clearDetail: (path?: string) => void;
};

const store = create<MobileAppBarState>((set) => ({
  path: null,
  trailing: null,
  detailPath: null,
  detail: null,
  setTrailing: (path, trailing) => set({ path, trailing }),
  clearTrailing: (path) =>
    set((s) => (path === undefined || s.path === path ? { path: null, trailing: null } : s)),
  setDetail: (path, detail) => set({ detailPath: path, detail }),
  clearDetail: (path) =>
    set((s) =>
      path === undefined || s.detailPath === path ? { detailPath: null, detail: null } : s,
    ),
}));

function useMobileAppBarState<T>(selector: (state: MobileAppBarState) => T): T {
  const pathname = usePathname();
  return store((s) =>
    selector({
      ...s,
      trailing: s.path === pathname ? s.trailing : null,
      detail: s.detailPath === pathname ? s.detail : null,
    }),
  );
}

/** The store, read through the current pathname (`trailing` and `detail` are null unless set for this route). */
export const useMobileAppBar = Object.assign(useMobileAppBarState, {
  getState: store.getState,
  setState: store.setState,
});
