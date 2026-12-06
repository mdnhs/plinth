// client: visibility switches and the Danger zone delete button (PRJ-042)
"use client";

import { VisibilityCard as KitVisibilityCard } from "@/features/content-editor/client";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import type { EditorFields } from "./basics-card";

/** Visibility card `163:6868` (PRJ-042). */
export function VisibilityCard({ value, update }: Pick<EditorFields, "value" | "update">) {
  return (
    <KitVisibilityCard
      slotPrefix="project"
      items={[
        {
          id: "homepage",
          label: "Show on homepage",
          description: "Appears in Proof of Work and on the All projects page.",
          checked: value.showOnHomepage,
          onChange: (showOnHomepage) => update({ showOnHomepage }),
        },
        {
          id: "case-study",
          label: "Show case study page",
          description: "Turn off to show the card only, without a details page.",
          checked: value.showCaseStudy,
          onChange: (showCaseStudy) => update({ showCaseStudy }),
        },
      ]}
    />
  );
}

/** Danger zone `163:6882`: `card`, 1px `destructive-border`, radius xl, padding 16/20, gap 16. */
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
      data-testid="project-danger-zone"
      data-slot="project-danger-zone"
      className="flex items-center gap-space-4 rounded-xl border border-destructive-border bg-card px-space-5 py-space-4 shadow-sm"
    >
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="text-label-small leading-[18px] text-foreground">Delete this project</span>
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
