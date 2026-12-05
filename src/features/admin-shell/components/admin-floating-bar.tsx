// client: positions a floating editor bar from the sidebar's collapsed state
"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { useAdminSidebarState } from "./admin-sidebar-state";

/**
 * The frame of an editor's floating SaveBar (ADM-035, Figma 100:5372 / 96:2955): fixed 24px from the bottom and the
 * sides, the bar centred in it, shown from `lg`. Its left edge follows the sidebar (ADM-018, ADM-019): 24px past the
 * 256px sidebar, or past the 64px rail when collapsed, so the bar stays centred on the content column.
 */
export function AdminFloatingBar({
  children,
  ...props
}: { children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const { collapsed } = useAdminSidebarState();
  return (
    <div
      data-slot="admin-floating-bar"
      data-sidebar={collapsed ? "collapsed" : "expanded"}
      className={`pointer-events-none fixed right-6 bottom-6 left-6 z-30 hidden justify-center lg:flex ${
        collapsed ? "lg:left-[88px]" : "lg:left-[280px]"
      }`}
    >
      <div className="pointer-events-auto" {...props}>
        {children}
      </div>
    </div>
  );
}
