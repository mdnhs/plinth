import { AdminNavItem } from "@/shared/ui/admin/nav-item";

export function AdminNavItemEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="admin-nav-item-default" className="flex w-[224px]">
        <AdminNavItem label="Overview" icon="dashboard-square-01" href="#admin-nav-item" />
      </div>
      <div data-figma="admin-nav-item-hover" className="flex w-[224px]">
        <AdminNavItem label="Overview" icon="dashboard-square-01" href="#admin-nav-item" />
      </div>
      <div data-figma="admin-nav-item-active" className="flex w-[224px]">
        <AdminNavItem label="Overview" icon="dashboard-square-01" href="#admin-nav-item" active />
      </div>
      <div data-figma="admin-nav-item-extras" className="flex w-[224px] flex-col gap-space-1">
        <AdminNavItem label="Experience" icon="briefcase-01" href="#admin-nav-item" count={3} />
        <AdminNavItem label="Messages" icon="inbox" href="#admin-nav-item" unread={2} />
        <AdminNavItem label="Blog" icon="note-edit" href="#admin-nav-item" disabled />
      </div>
    </div>
  );
}

