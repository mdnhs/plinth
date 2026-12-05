import { create } from "zustand";
import type { MobileTrailingAction } from "../lib/admin-nav";

/**
 * A page's live override of the mobile Detail app bar's trailing action (EXP-052): the route config
 * (`mobileTrailingForPath`) gives the icon and label at render time, and an editor fills in what only it knows
 * (the eye button's public URL once the role is live). The page clears it when it unmounts.
 */
type MobileAppBarState = {
  trailing: Partial<MobileTrailingAction> | null;
  setTrailing: (trailing: Partial<MobileTrailingAction>) => void;
  clearTrailing: () => void;
};

export const useMobileAppBar = create<MobileAppBarState>((set) => ({
  trailing: null,
  setTrailing: (trailing) => set({ trailing }),
  clearTrailing: () => set({ trailing: null }),
}));
