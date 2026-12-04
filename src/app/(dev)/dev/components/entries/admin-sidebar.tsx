import { AdminSidebar } from "@/shared/ui/admin/sidebar";

const sidebarProfile = {
  name: "Alex Rivera",
  role: "Portfolio admin",
  avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" },
};

export function AdminSidebarEntry() {
  return (
    <div data-figma="admin-sidebar" className="flex w-[256px]">
      <AdminSidebar
        owner={sidebarProfile}
        primaryItem={{ label: "Overview", icon: "dashboard-square-01", href: "#overview" }}
        groups={[
          {
            label: "Content",
            items: [
              { label: "Profile & hero", icon: "user", href: "#profile" },
              { label: "Experience", icon: "briefcase-01", href: "#experience", count: 3 },
              { label: "Projects", icon: "code-folder", href: "#projects", count: 5 },
              { label: "Education", icon: "mortarboard-01", href: "#education", count: 1 },
              { label: "Tech stack", icon: "code", href: "#stack", count: 14 },
              { label: "Blog", icon: "note-edit", href: "#blog", count: 6 },
            ],
          },
          {
            label: "Inbox",
            items: [{ label: "Messages", icon: "inbox", href: "#messages", unread: 2 }],
          },
          {
            label: "Site",
            items: [
              { label: "Sections & layout", icon: "layers-01", href: "#sections" },
              { label: "SEO", icon: "globe-02", href: "#seo" },
              { label: "Settings", icon: "settings-01", href: "#settings" },
            ],
          },
        ]}
        site={{ label: "Site is live", domain: "alexrivera.dev", href: "#site" }}
        className="h-[900px]"
      />
    </div>
  );
}

