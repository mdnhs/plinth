// client: interactive SaveBar buttons
"use client";

import { AdminSaveBar } from "@/shared/ui/admin/save-bar";

const noop = () => {};

export function AdminSaveBarEntry() {
  return (
    <div className="flex max-w-full flex-col items-start gap-space-4 overflow-x-auto">
      <div
        data-figma="admin-save-bar-dirty"
        className="flex h-[102px] w-[800px] items-start bg-surface-subtle pt-[12px] pl-[20px]"
      >
        <AdminSaveBar
          state="dirty"
          dirtyCount={3}
          onDiscard={noop}
          onSaveDraft={noop}
          onPublish={noop}
        />
      </div>
      <div
        data-figma="admin-save-bar-saving"
        className="flex h-[102px] w-[800px] items-start bg-surface-subtle pt-[12px] pl-[20px] [&_button:nth-of-type(1)]:min-w-[79px] [&_button:nth-of-type(2)]:min-w-[96px] [&_button:nth-of-type(3)]:min-w-[105px]"
      >
        <AdminSaveBar state="saving" onDiscard={noop} onSaveDraft={noop} onPublish={noop} />
      </div>
      <div
        data-figma="admin-save-bar-saved"
        className="flex h-[98px] w-[800px] items-start bg-surface-subtle pt-[12px] pl-[20px]"
      >
        <AdminSaveBar
          state="saved"
          savedDetail="Draft · 2 min ago"
          onDiscard={noop}
          onSaveDraft={noop}
          onPublish={noop}
        />
      </div>
    </div>
  );
}

