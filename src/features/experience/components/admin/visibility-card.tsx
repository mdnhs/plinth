// client: visibility switches and the Danger zone delete button (EXP-040)
"use client";

import { VisibilityCard as KitVisibilityCard } from "@/features/content-editor/client";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import type { EditorFields } from "./basics-card";

/** Visibility card `100:5305` (OD-110). */
export function VisibilityCard({ value, update }: Pick<EditorFields, "value" | "update">) {
  return (
    <KitVisibilityCard
      slotPrefix="experience"
      items={[
        {
          id: "homepage",
          label: "Show on homepage",
          description: "Appears in the Experience section and the All experience page.",
          checked: value.showOnHomepage,
          onChange: (showOnHomepage) => update({ showOnHomepage }),
        },
        {
          id: "details",
          label: "Show “View details” link",
          description: "Turn off if this role has no details page yet.",
          checked: value.showDetailsLink,
          onChange: (showDetailsLink) => update({ showDetailsLink }),
        },
      ]}
    />
  );
}

/** Danger zone `100:5319`: `card`, 1px `destructive-border`, radius xl, padding 16/20, gap 16. */
export function DangerZoneCard({
  onDelete,
  disabled,
}: {
  onDelete: () => void;
  disabled?: boolean;
}) {
  return (
    <section
      aria-label="Danger zone"
      data-testid="experience-danger-zone"
      data-slot="experience-danger-zone"
      className="flex items-center gap-space-4 rounded-xl border border-destructive-border bg-card px-space-5 py-space-4 shadow-sm"
    >
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="text-label-small leading-[18px] text-foreground">Delete this role</span>
        <span className="text-caption leading-4 text-muted-foreground">
          Removes it from the site and the admin. You’ll be asked to confirm.
        </span>
      </div>
      <Button
        variant="outline"
        disabled={disabled}
        onClick={onDelete}
        className="w-[99px] text-destructive"
      >
        <Icon name="delete-02" size={16} />
        Delete
      </Button>
    </section>
  );
}
