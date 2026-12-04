// client: interactive preview for mobile admin bars
"use client";

import { MobileActionBar } from "@/shared/ui/admin/mobile-action-bar";
import { MobileAppBar } from "@/shared/ui/admin/mobile-app-bar";
import { MobileTabBar } from "@/shared/ui/admin/mobile-tab-bar";

const noop = () => {};

export function AdminMobileBarsEntry() {
  return (
    <div className="flex max-w-full flex-col items-start gap-space-6 overflow-x-auto">
      <div className="flex flex-col gap-space-3">
        <div data-figma="admin-mobile-app-bar-root" className="flex w-[390px]">
          <MobileAppBar
            type="root"
            title="Overview"
            owner={{ name: "Alex Rivera", avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" } }}
            onSearch={noop}
            onAccount={noop}
          />
        </div>
        <div data-figma="admin-mobile-app-bar-detail" className="flex w-[390px]">
          <MobileAppBar
            type="detail"
            title="Experience"
            onBack={noop}
            onTrailing={noop}
          />
        </div>
      </div>

      <div data-figma="admin-mobile-tab-bar" className="flex w-[390px]">
        <MobileTabBar
          items={[
            { id: "overview", label: "Overview", icon: "dashboard-square-01", href: "#overview" },
            { id: "content", label: "Content", icon: "layers-01", href: "#content" },
            { id: "inbox", label: "Inbox", icon: "inbox", href: "#inbox", unread: 2 },
            { id: "site", label: "Site", icon: "settings-01", href: "#site" },
          ]}
          activeId="overview"
        />
      </div>

      <div className="flex flex-col gap-space-3">
        <div data-figma="admin-mobile-action-bar-dirty" className="flex w-[390px]">
          <MobileActionBar
            state="dirty"
            dirtyCount={3}
            onDiscard={noop}
            onSaveDraft={noop}
            onPublish={noop}
          />
        </div>
        <div data-figma="admin-mobile-action-bar-saved" className="flex w-[390px]">
          <MobileActionBar
            state="saved"
            savedDetail="2 min ago"
            onSaveDraft={noop}
            onPublish={noop}
          />
        </div>
      </div>
    </div>
  );
}

