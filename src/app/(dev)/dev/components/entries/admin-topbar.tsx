// client: interactive search field
"use client";

import { useState } from "react";
import { AdminTopbar } from "@/shared/ui/admin/topbar";

export function AdminTopbarEntry() {
  const [query, setQuery] = useState("");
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
          searchValue={query}
          onSearchChange={setQuery}
          showShortcut
        />
      </div>
    </div>
  );
}

