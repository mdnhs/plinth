import { CountBadge } from "@/shared/ui/count-badge";

// Figma Badge / Count 115:793: Tone=Brand 115:789 and Tone=Neutral 115:791 (20x18, "2"), plus larger counts.
// The Figma digit box is a whole 8px (the pill is 20 wide); Chrome's "2" is 7.16, so 20 is pinned as the min width.
const pin = "[&_[data-slot=count-badge]]:min-w-[20px]";

export function CountBadgeEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="count-badge-brand" className={`flex w-fit ${pin}`}>
        <CountBadge tone="brand" count={2} />
      </div>
      <div data-figma="count-badge-neutral" className={`flex w-fit ${pin}`}>
        <CountBadge tone="neutral" count={2} />
      </div>
      <div data-figma="count-badge-wide" className="flex w-fit gap-space-2">
        <CountBadge tone="brand" count={128} />
        <CountBadge tone="neutral" count={0} />
      </div>
    </div>
  );
}
