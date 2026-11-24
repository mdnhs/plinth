// client: the live demo calls toast() from buttons
"use client";

import { Button } from "@/shared/ui/button";
import { Toast, Toaster, toast, type ToastType } from "@/shared/ui/toast";

const noop = () => {};
const copy = { title: "Experience published", description: "It’s live on your portfolio now." };

// Figma Toast 87:872: Type=Success 87:838, Error 87:849 and Info 87:861 with the node copy, Action "Undo"
// and Close shown. Each render is 400x105 (Info 400x101: the frame clips its shadow): the 360x65 toast at
// (20, 12) on the frame's `surface-subtle` fill with the Shadow/md bleed. Figma rounds the "Undo" text box
// up to 36 (Chrome 35.x), so the frames pin the action width (Task 7 rule).
export function ToastEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {(["success", "error", "info"] as const).map((type) => (
        <div
          key={type}
          data-figma={`toast-${type}`}
          className={`flex w-[400px] items-start bg-surface-subtle pt-[12px] pl-[20px] [&_[data-slot=toast-action]]:min-w-[36px] [&_[data-slot=toast-action]]:text-left ${type === "info" ? "h-[101px]" : "h-[105px]"}`}
        >
          <Toast type={type} {...copy} action={{ label: "Undo", onClick: noop }} onDismiss={noop} />
        </div>
      ))}
      <div data-figma="toast-natural" className="flex">
        <Toast type="success" {...copy} action={{ label: "Undo", onClick: noop }} />
      </div>
      <div data-figma="toast-minimal" className="flex">
        <Toast type="info" title="Saved" />
      </div>
      <div className="flex gap-space-2" data-figma="toast-live">
        {(["success", "error", "info"] as ToastType[]).map((type) => (
          <Button
            key={type}
            variant="outline"
            onClick={() =>
              toast({
                type,
                ...copy,
                action: type === "success" ? { label: "Undo", onClick: noop } : undefined,
              })
            }
          >
            Show {type} toast
          </Button>
        ))}
      </div>
      <Toaster />
    </div>
  );
}
