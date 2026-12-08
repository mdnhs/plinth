import type { MobileTrailingAction } from "@/shared/ui/admin/mobile-app-bar";
import type { MobileTabBarItem } from "@/shared/ui/admin/mobile-tab-bar";
import type { AdminSidebarGroup, AdminSidebarItem } from "@/shared/ui/admin/sidebar";
import { ADMIN_PAGE_KEYS, isAdminPagePath } from "./admin-routes";

export const ADMIN_PRIMARY_ITEM: AdminSidebarItem = {
  label: "Overview",
  icon: "dashboard-square-01",
  href: "/admin",
};

/** Fixed sidebar navigation groups and order (ADM-011, ADM-012, OD-50; Testimonials TST-052, OD-231). */
export const ADMIN_NAV_GROUPS: readonly AdminSidebarGroup[] = [
  {
    label: "Content",
    items: [
      { label: "Profile & hero", icon: "user", href: "/admin/profile" },
      { label: "Experience", icon: "briefcase-01", href: "/admin/experience" },
      { label: "Projects", icon: "code-folder", href: "/admin/projects" },
      { label: "Education", icon: "mortarboard-01", href: "/admin/education" },
      { label: "Tech stack", icon: "code", href: "/admin/stack" },
      { label: "Blog", icon: "note-edit", href: "/admin/blog" },
      // Undrawn in `89:893` (OD-231): last, after Blog (TST-052).
      { label: "Testimonials", icon: "quote-down", href: "/admin/testimonials" },
    ],
  },
  {
    label: "Inbox",
    items: [{ label: "Messages", icon: "inbox", href: "/admin/messages" }],
  },
  {
    label: "Site",
    items: [
      { label: "Sections & layout", icon: "layers-01", href: "/admin/sections" },
      // PGS-030 (OD-209): About, legal pages and the footer; not drawn in the admin Figma.
      { label: "Pages", icon: "file-01", href: "/admin/pages" },
      { label: "SEO", icon: "search-01", href: "/admin/seo" },
      { label: "Settings", icon: "settings-01", href: "/admin/settings" },
    ],
  },
];

export const ADMIN_MOBILE_TABS: readonly MobileTabBarItem[] = [
  { id: "overview", label: "Overview", icon: "dashboard-square-01", href: "/admin" },
  { id: "content", label: "Content", icon: "layers-01", href: "/admin/content" },
  { id: "inbox", label: "Inbox", icon: "inbox", href: "/admin/messages" },
  { id: "site", label: "Site", icon: "settings-01", href: "/admin/site" },
];

/** A registered nav count as the chrome reads it (`AdminNavCount` without the summary line). */
export type NavCountStat = { count: number; variant?: "count" | "unread" };

/**
 * The nav groups with each registered count on its item (EXP-078); other items keep no count (ADM-012). An
 * `unread` count becomes the item's unread badge, only while it is above zero (MSG-059).
 */
export function withNavCounts(
  groups: readonly AdminSidebarGroup[],
  counts: Record<string, NavCountStat> = {},
): AdminSidebarGroup[] {
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => {
      const stat = counts[item.href];
      if (!stat) return item;
      if (stat.variant === "unread") return stat.count > 0 ? { ...item, unread: stat.count } : item;
      return { ...item, count: stat.count };
    }),
  }));
}

/** The mobile tabs with the unread badge of an `unread` count on its tab (ADM-022, MSG-059); plain counts are not shown. */
export function withTabCounts(
  tabs: readonly MobileTabBarItem[],
  counts: Record<string, NavCountStat> = {},
): MobileTabBarItem[] {
  return tabs.map((tab) => {
    const stat = counts[tab.href];
    return stat?.variant === "unread" && stat.count > 0 ? { ...tab, unread: stat.count } : tab;
  });
}

export const ADMIN_CONTENT_ROUTES = ADMIN_NAV_GROUPS[0]!.items;
export const ADMIN_SITE_ROUTES = ADMIN_NAV_GROUPS[2]!.items;

export type AdminJumpTarget = AdminSidebarItem & { section: string };

export const ADMIN_JUMP_TARGETS: readonly AdminJumpTarget[] = [
  { ...ADMIN_PRIMARY_ITEM, section: "Admin" },
  ...ADMIN_NAV_GROUPS.flatMap((group) =>
    group.items.map((item) => ({ ...item, section: group.label })),
  ),
];

const MOBILE_ROOT_TITLES: Record<string, string> = {
  "/admin": "Overview",
  "/admin/content": "Content",
  "/admin/messages": "Inbox",
  "/admin/site": "Site",
};

export function isRootMobilePath(pathname: string): boolean {
  return Object.hasOwn(MOBILE_ROOT_TITLES, pathname);
}

export function mobileTabIdForPath(pathname: string): string {
  if (
    pathname === "/admin/content" ||
    ADMIN_CONTENT_ROUTES.some((i) => pathname.startsWith(i.href))
  ) {
    return "content";
  }
  if (pathname.startsWith("/admin/messages")) {
    return "inbox";
  }
  if (pathname === "/admin/site" || ADMIN_SITE_ROUTES.some((i) => pathname.startsWith(i.href))) {
    return "site";
  }
  return "overview";
}

/** `/admin/experience/new` and `/admin/experience/<id>`: the editor screens of `109:4940`. */
const EXPERIENCE_EDITOR = /^\/admin\/experience\/[^/]+$/;
/** `/admin/projects/new` and `/admin/projects/<id>`: the project editor (PRJ-052, the `109:4940` look, OD-144). */
const PROJECT_EDITOR = /^\/admin\/projects\/[^/]+$/;
/** `/admin/pages/<key>`: a page editor (PGS-051, the `109:4940` look); unknown keys are the admin 404. */
const PAGE_EDITOR = new RegExp(`^/admin/pages/(${ADMIN_PAGE_KEYS.join("|")})/?$`);

/** The editor names of `/admin/pages/<key>` (PGS-030, PGS-033): fixed UI labels, as the Pages list. */
const PAGE_EDITOR_TITLES: Record<(typeof ADMIN_PAGE_KEYS)[number], string> = {
  about: "About",
  privacy: "Privacy Policy",
  terms: "Terms",
  not_found: "Not found page",
};
/** `/admin/blog/new` and `/admin/blog/<id>`: the writing editor (BLG-052, OD-198); not `/admin/blog/<id>/preview`. */
const BLOG_EDITOR = /^\/admin\/blog\/[^/]+$/;

export type { MobileTrailingAction };

/** The Detail app bar title (ADM-021): the page label, or the editor title of Figma `109:4940` (EXP-052). */
export function mobileTitleForPath(pathname: string): string {
  if (pathname === "/admin/experience/new") return "New experience";
  if (EXPERIENCE_EDITOR.test(pathname)) return "Edit experience";
  if (pathname === "/admin/projects/new") return "New project";
  if (PROJECT_EDITOR.test(pathname)) return "Edit project";
  if (pathname === "/admin/blog/new") return "New post";
  if (BLOG_EDITOR.test(pathname)) return "Edit post";
  return breadcrumbForPath(pathname).page;
}

/**
 * The Detail app bar's one action (Figma `107:4776` "back, centered title, one action"): "+" on the Experience
 * list (`108:5117`, EXP-050), the Projects list (`109:5057`, PRJ-050), the Education list (EDU-050), the Tech
 * stack page (TEC-050) and the Testimonials list (TST-050), the eye (View on site) on their editors (`109:4940`, EXP-052, PRJ-052; disabled until the
 * editor reports a live role or project). Other pages keep the account menu.
 */
export function mobileTrailingForPath(pathname: string): MobileTrailingAction | null {
  if (pathname === "/admin/experience") {
    return { label: "Add experience", icon: "plus-sign", href: "/admin/experience/new" };
  }
  if (pathname === "/admin/projects") {
    return { label: "Add project", icon: "plus-sign", href: "/admin/projects/new" };
  }
  if (pathname === "/admin/blog") {
    return { label: "Write a post", icon: "plus-sign", href: "/admin/blog/new" };
  }
  if (pathname === "/admin/education") {
    // The editor is a sheet on the list (EDU-050, OD-166): the list's override opens it in place.
    return { label: "Add education", icon: "plus-sign", href: "/admin/education?edit=new" };
  }
  if (pathname === "/admin/stack") {
    // The technology editor is a sheet on the page (TEC-050, OD-183): the page's override opens it in place.
    return { label: "Add technology", icon: "plus-sign", href: "/admin/stack?edit=new" };
  }
  if (pathname === "/admin/testimonials") {
    // The testimonial editor is a sheet on the list (TST-050): the list's override opens it in place.
    return { label: "Add testimonial", icon: "plus-sign", href: "/admin/testimonials?edit=new" };
  }
  if (EXPERIENCE_EDITOR.test(pathname) || PROJECT_EDITOR.test(pathname)) {
    return { label: "View on site", icon: "view", disabled: true };
  }
  if (BLOG_EDITOR.test(pathname)) {
    // The eye is Preview (BLG-052): the editor saves first and opens the preview, so it enables it with its handler.
    return { label: "Preview", icon: "view", disabled: true };
  }
  return null;
}

/**
 * A search icon left of the Detail bar's action (BLG-050, OD-198: "search behind the app bar search icon"); the page
 * supplies what it does through the store's `setSearch`.
 */
export function mobileSearchForPath(pathname: string): MobileTrailingAction | null {
  if (pathname === "/admin/blog") return { label: "Search posts", icon: "search-01" };
  return null;
}

/** Editor screens dock the Mobile Action Bar where the tab bar was (`109:4940` draws no tab bar, EXP-052). */
export function hidesMobileTabBar(pathname: string): boolean {
  return (
    EXPERIENCE_EDITOR.test(pathname) ||
    PROJECT_EDITOR.test(pathname) ||
    PAGE_EDITOR.test(pathname) ||
    BLOG_EDITOR.test(pathname)
  );
}

export function mobileBackHrefForPath(pathname: string): string {
  if (EXPERIENCE_EDITOR.test(pathname)) return "/admin/experience";
  if (PROJECT_EDITOR.test(pathname)) return "/admin/projects";
  if (PAGE_EDITOR.test(pathname)) return "/admin/pages";
  if (BLOG_EDITOR.test(pathname)) return "/admin/blog";
  const tab = mobileTabIdForPath(pathname);
  if (tab === "content") return "/admin/content";
  if (tab === "site") return "/admin/site";
  return "/admin";
}

/** Resolves the Topbar breadcrumb `{ section, page }` for an admin route (ADM-014). */
export function breadcrumbForPath(pathname: string): { section: string; page: string } {
  if (pathname === "/admin") return { section: "Admin", page: "Overview" };
  // PGS-075: a path outside the admin route table is the admin 404 (`/admin/pages/contact` included, PGS-037).
  if (!isAdminPagePath(pathname)) return { section: "Admin", page: "Not found" };
  const editor = PAGE_EDITOR.exec(pathname);
  if (editor) {
    return {
      section: "Site / Pages",
      page: PAGE_EDITOR_TITLES[editor[1] as (typeof ADMIN_PAGE_KEYS)[number]],
    };
  }
  const hit = ADMIN_JUMP_TARGETS.find(
    (item) =>
      item.href !== "/admin" && (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  );
  if (hit) return { section: hit.section, page: hit.label };
  if (pathname === "/admin/content") return { section: "Content", page: "Content" };
  if (pathname === "/admin/site") return { section: "Site", page: "Site" };
  return { section: "Admin", page: "Overview" };
}
