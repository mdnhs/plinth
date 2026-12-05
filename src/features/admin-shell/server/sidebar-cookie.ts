import { cookies } from "next/headers";
import { ADMIN_SIDEBAR_COOKIE, parseSidebarCollapsed } from "../lib/sidebar-state";

/** Whether the desktop sidebar starts collapsed for this request (ADM-019); read by the shell layout. */
export async function readAdminSidebarCollapsed(): Promise<boolean> {
  const store = await cookies();
  return parseSidebarCollapsed(store.get(ADMIN_SIDEBAR_COOKIE)?.value);
}
