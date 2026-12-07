import { StatusBadge } from "@/shared/ui/status-badge";

// Figma Badge / Status 74:679: Published 74:667 (86x22), Draft 74:670 (59), Hidden 74:673 (70), New 74:676 (55).
// Figma text boxes are whole pixels; Chrome's are fractional (Draft is 58.48 wide), so the node width is
// pinned as the badge's min width inside the frame (docs/figma-issues.md).
const frames = {
  published: "[&_[data-slot=status-badge]]:min-w-[86px]",
  draft: "[&_[data-slot=status-badge]]:min-w-[59px]",
  hidden: "[&_[data-slot=status-badge]]:min-w-[70px]",
  new: "[&_[data-slot=status-badge]]:min-w-[55px]",
  // Undrawn (OD-197): no node width to pin.
  scheduled: "",
} as const;

export function StatusBadgeEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {(Object.keys(frames) as (keyof typeof frames)[]).map((status) => (
        <div
          key={status}
          data-figma={`status-${status}`}
          className={`flex w-fit ${frames[status]}`}
        >
          <StatusBadge status={status} />
        </div>
      ))}
    </div>
  );
}
