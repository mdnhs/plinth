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
  "/admin/blog/new",
  "/admin/blog/[id]",
  "/admin/blog/[id]/preview",
  "/admin/content",
  "/admin/education",
  "/admin/experience",
  "/admin/experience/new",
  "/admin/experience/[id]",
  "/admin/messages",
  "/admin/pages",
  "/admin/pages/[key]",
  "/admin/profile",
  "/admin/projects",
  "/admin/projects/new",
  "/admin/projects/[id]",
  "/admin/sections",
  "/admin/seo",
  "/admin/settings",
  "/admin/site",
  "/admin/stack",
  "/admin/testimonials",
] as const;

/** The page keys of `/admin/pages/[key]` (PGS-037): `/admin/pages/contact` is the admin 404. Equals `PAGE_KEYS`. */
export const ADMIN_PAGE_KEYS = ["about", "privacy", "terms", "not_found"] as const;

/** Dynamic segments that take only fixed values; every other `[param]` is any one segment. */
const ROUTE_PARAM_VALUES: Partial<Record<(typeof ADMIN_PAGE_ROUTES)[number], readonly string[]>> = {
  "/admin/pages/[key]": ADMIN_PAGE_KEYS,
};

const PATTERNS = ADMIN_PAGE_ROUTES.map((route) => {
  const values = ROUTE_PARAM_VALUES[route];
  const segment = values ? `(?:${values.join("|")})` : "[^/]+";
  return new RegExp(`^${route.replace(/\[[^\]/]+\]/g, segment)}$`);
});

/** Whether an admin pathname (no query, an optional trailing slash) is one of the admin pages. */
export function isAdminPagePath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PATTERNS.some((pattern) => pattern.test(path));
}
