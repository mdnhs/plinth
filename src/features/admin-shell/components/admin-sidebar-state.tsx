// client: holds the desktop sidebar's collapsed state and writes the cookie when the hamburger toggles it
"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { sidebarCookieString } from "../lib/sidebar-state";

/** id of the desktop sidebar element, the target of the toggle's `aria-controls` (ADM-018). */
export const ADMIN_SIDEBAR_ID = "admin-sidebar";

type SidebarState = { collapsed: boolean; toggle: () => void };

const SidebarStateContext = createContext<SidebarState>({ collapsed: false, toggle: () => {} });

/**
 * Collapse state for the desktop shell (ADM-018, ADM-019, OD-123). `initialCollapsed` comes from the
 * `plinth-admin-sidebar` cookie read by the server layout, so the first paint already has the right width;
 * each toggle updates the state and rewrites the cookie. Children stay server components.
 */
export function AdminSidebarStateProvider({
  initialCollapsed,
  children,
}: {
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = useCallback(() => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = sidebarCookieString(next, window.location.protocol === "https:");
  }, [collapsed]);
  const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle]);
  return <SidebarStateContext.Provider value={value}>{children}</SidebarStateContext.Provider>;
}

export function useAdminSidebarState(): SidebarState {
  return useContext(SidebarStateContext);
}

/**
 * Hamburger at the left of the desktop topbar (ADM-018, OD-123): a borderless ghost button (owner ruling), 44x44
 * target, 20px `menu-01`, transparent at rest, `surface-subtle` on hover, focus = the 3px accent glow plus a 1px
 * `ring` outline (no border, so nothing shifts) and the forced-colors Highlight outline.
 */
export function AdminSidebarToggle() {
  const { collapsed, toggle } = useAdminSidebarState();
  return (
    <button
      type="button"
      data-slot="admin-sidebar-toggle"
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      aria-expanded={!collapsed}
      aria-controls={ADMIN_SIDEBAR_ID}
      onClick={toggle}
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-foreground outline-none hover:bg-surface-subtle focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced"
    >
      <Icon name="menu-01" size={20} />
    </button>
  );
}
