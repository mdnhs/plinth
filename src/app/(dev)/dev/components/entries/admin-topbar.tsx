import { AdminSearch } from "@/features/admin-shell";
import { AdminTopbar } from "@/shared/ui/admin/topbar";

/** The topbar with the shell's Search Card (ADM-025, OD-124) over the real admin destinations; rows do nothing here. */
export function AdminTopbarEntry() {
  return (
    <div className="max-w-full overflow-x-auto">
      <div
        data-figma="admin-topbar"
        className="flex w-[1184px] [&_[data-slot=button]]:min-w-[113px]"
      >
        <AdminTopbar
          section="Content"
          page="Experience"
          siteUrl="#site"
          search={<AdminSearch pathname="/dev/components" onNavigate={() => {}} />}
        />
      </div>
    </div>
  );
}
