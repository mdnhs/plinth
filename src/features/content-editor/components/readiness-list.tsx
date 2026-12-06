import { useId } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { SlotPrefix } from "./editor-card";

/** One line of Ready to publish: `optional` lines are advisory (they never block publishing). */
export type ReadinessCheck = { id: string; label: string; met: boolean; optional?: boolean };

/**
 * Ready to publish `100:5355` (EXP-041): `card`, 1px `border`, radius xl, padding 16, Shadow/sm; the title and one
 * line per check (a green check when met, an amber alert when not, with "(done)" / "(not yet)" for screen readers).
 */
export function ReadinessList({
  slotPrefix,
  checks,
}: SlotPrefix & { checks: readonly ReadinessCheck[] }) {
  // Unique per instance: two editors on one page keep distinct headings (EXP-041). `useId` works on the server too.
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-testid={`${slotPrefix}-ready`}
      data-slot={`${slotPrefix}-ready`}
      className="flex flex-col gap-space-2-5 rounded-xl border border-border bg-card p-space-4 shadow-sm"
    >
      <h2 id={titleId} className="text-label-small leading-[18px] text-foreground">
        Ready to publish
      </h2>
      <ul className="flex flex-col gap-space-2-5">
        {checks.map((check) => (
          <li
            key={check.id}
            data-met={check.met}
            className={`flex items-center gap-space-2 text-caption leading-4 ${check.met ? "text-foreground" : "text-muted-foreground"}`}
          >
            {check.met ? (
              <Icon name="checkmark-circle-02" size={16} className="shrink-0 text-success" />
            ) : (
              <Icon name="alert-circle" size={16} className="shrink-0 text-warning" />
            )}
            <span data-slot="check-label">{check.label}</span>
            <span className="sr-only">{check.met ? "(done)" : "(not yet)"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
