import { ADMIN_NAV_GROUPS, ADMIN_PRIMARY_ITEM } from "@/features/admin-shell";
import { AdminSidebar } from "@/shared/ui/admin/sidebar";

const sidebarProfile = {
  name: "Alex Rivera",
  role: "Portfolio admin",
  avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" },
};

// Figma 89:893 sample counts and the unread badge (OD-50: the real shell shows them once the slices exist).
const figmaCounts: Record<string, { count?: number; unread?: number }> = {
  Experience: { count: 3 },
  Projects: { count: 5 },
  Education: { count: 1 },
  "Tech stack": { count: 14 },
  Blog: { count: 6 },
  Messages: { unread: 2 },
};

/**
 * Items the shell adds that `89:893` does not draw (Pages, PGS-030; Testimonials, OD-231): left out here so the drawn baseline stays
 * a like-for-like comparison; the added row is compared on its own in the item look (TST-052).
 */
const UNDRAWN_HREFS = new Set(["/admin/pages", "/admin/testimonials"]);

/**
 * The sidebar with the admin shell's own navigation config (labels, icons, order), so the pixel comparison with
 * Figma `89:893` also checks the shell's icons (a wrong icon fails `admin-sidebar.spec.ts`).
 */
export function AdminSidebarEntry() {
  return (
    <div data-figma="admin-sidebar" className="flex w-[256px]">
      <AdminSidebar
        owner={sidebarProfile}
        primaryItem={{ ...ADMIN_PRIMARY_ITEM, href: "#overview" }}
        groups={ADMIN_NAV_GROUPS.map((group) => ({
          ...group,
          // Figma `89:893` predates the Pages (PGS-030, OD-209) and Testimonials (OD-231) items: the drawn frame is
          // compared without them.
          items: group.items
            .filter((item) => !UNDRAWN_HREFS.has(item.href))
            .map((item) => ({
              ...item,
              href: `#${item.label.toLowerCase().replace(/[^a-z]+/g, "-")}`,
              ...figmaCounts[item.label],
            })),
        }))}
        site={{ label: "Site is live", domain: "alexrivera.dev", href: "#site" }}
        className="h-[900px]"
      />
    </div>
  );
}
