type Status = "published" | "draft" | "hidden" | "new" | "empty" | "scheduled";

type StatusBadgeProps = { status: Status };

const styles: Record<Status, { label: string; pill: string; dot: string; text: string }> = {
  published: {
    label: "Published",
    pill: "bg-success-subtle",
    dot: "bg-success",
    text: "text-brand-foreground",
  },
  draft: {
    label: "Draft",
    pill: "bg-muted",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
  hidden: {
    label: "Hidden",
    pill: "bg-muted",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
  // Undrawn (PGS-031, OD-209): a page without the text it needs, in the Hidden look.
  empty: {
    label: "Empty",
    pill: "bg-muted",
    dot: "bg-muted-foreground",
    text: "text-muted-foreground",
  },
  // Figma draws New exactly like Published (docs/figma-issues.md).
  new: {
    label: "New",
    pill: "bg-success-subtle",
    dot: "bg-success",
    text: "text-brand-foreground",
  },
  // Undrawn (OD-197): the `info` tone. The Figma variables have no info colour, so the tone is the existing
  // amber status set (`warning-subtle` / `warning-foreground` / `warning`), the only drawn tone that is
  // neither Published (success) nor Draft (muted) in every accent.
  scheduled: {
    label: "Scheduled",
    pill: "bg-warning-subtle",
    dot: "bg-warning",
    text: "text-warning-foreground",
  },
};

/*
 * Figma Badge / Status 74:679 (Published 86x22, Draft 59, Hidden 70, New 55): pill (radius-full), padding
 * 3 / 10 / 3 / 8, gap 6, a 6px dot and a Label/XSmall (12 Medium) label. The label is the meaning, the
 * colour is only a cue; the line box is pinned to the Figma 16px (Chrome's `normal` is fractional).
 * In forced colors the fills are dropped, so the pill gets a 1px outline.
 */
export function StatusBadge({ status }: StatusBadgeProps) {
  const s = styles[status];
  return (
    <span
      data-slot="status-badge"
      data-status={status}
      className={`inline-flex items-center gap-space-1-5 rounded-full py-[3px] pr-space-2-5 pl-space-2 text-label-xsmall leading-4 whitespace-nowrap forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText] ${s.pill} ${s.text}`}
    >
      <span
        data-slot="status-dot"
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${s.dot}`}
      />
      {s.label}
    </span>
  );
}
