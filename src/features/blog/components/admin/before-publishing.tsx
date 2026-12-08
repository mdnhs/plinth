import { useId } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { PublishCheck } from "../../schemas/post";

/** Publish is described by this list (BLG-085). */
export const BEFORE_PUBLISHING_ID = "blog-before-publishing";

/**
 * Before publishing `98:3597` (BLG-045): `background`, 1px `border`, radius lg, padding 12/14, gap 8; Label/Small
 * title; one Caption line per check: a `brand` check when met, else the alert in `destructive` (blocking) or
 * `muted-foreground` (advisory). `highlighted` after a blocked Publish (BLG-042).
 */
export function BeforePublishing({
  checks,
  highlighted,
}: {
  checks: readonly PublishCheck[];
  highlighted: boolean;
}) {
  const titleId = useId();
  return (
    <section
      id={BEFORE_PUBLISHING_ID}
      aria-labelledby={titleId}
      data-slot="blog-before-publishing"
      data-highlighted={highlighted || undefined}
      className="flex w-full flex-col gap-space-2 rounded-lg border border-border bg-background px-space-3-5 py-space-3 data-[highlighted]:border-destructive-border data-[highlighted]:ring-2 data-[highlighted]:ring-destructive-border"
    >
      <h3 id={titleId} className="text-label-small leading-[18px] text-foreground">
        Before publishing
      </h3>
      <ul className="flex flex-col gap-space-2">
        {checks.map((check) => {
          const tone = check.met
            ? "text-foreground"
            : check.blocking
              ? "text-destructive"
              : "text-muted-foreground";
          return (
            <li
              key={check.id}
              data-slot="blog-check"
              data-check={check.id}
              data-met={check.met}
              className={`flex items-center gap-space-2 text-caption leading-4 ${tone}`}
            >
              {check.met ? (
                <Icon name="checkmark-circle-02" size={16} className="shrink-0 text-brand" />
              ) : (
                <Icon name="alert-circle" size={16} className="shrink-0" />
              )}
              <span>{check.label}</span>
              <span className="sr-only">
                {check.met ? "(done)" : check.blocking ? "(required)" : "(recommended)"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
