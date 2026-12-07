/**
 * The admin page route table (PGS-075): every page route under `src/app/(admin)/admin` as a pattern (`[id]` = one
 * segment). `admin-routes.test.ts` walks the route folders, so a new admin page must be listed here. An admin path
 * outside the table is the admin 404 ("Admin / Not found" in the breadcrumb).
 */
export const ADMIN_PAGE_ROUTES = [
  "/admin",
  "/admin/sign-in",
  "/admin/sign-in/code",
  "/admin/blog",
  "/admin/content",
  "/admin/education",
  "/admin/experience",
  "/admin/experience/new",
  "/admin/experience/[id]",
  "/admin/messages",
  "/admin/profile",
  "/admin/projects",
  "/admin/projects/new",
  "/admin/projects/[id]",
  "/admin/sections",
  "/admin/seo",
  "/admin/settings",
  "/admin/site",
  "/admin/stack",
] as const;

const PATTERNS = ADMIN_PAGE_ROUTES.map(
  (route) => new RegExp(`^${route.replace(/\[[^\]/]+\]/g, "[^/]+")}$`),
);

/** Whether an admin pathname (no query, an optional trailing slash) is one of the admin pages. */
export function isAdminPagePath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PATTERNS.some((pattern) => pattern.test(path));
}
