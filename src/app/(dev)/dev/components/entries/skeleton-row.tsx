import { SkeletonRow } from "@/shared/ui/skeleton-row";

// Figma Skeleton Row 87:921 (760x64). The row has no fill, so the Figma render shows the canvas grey
// (`border`, #e4e4e7) behind the shapes; the baseline frame reproduces it.
export function SkeletonRowEntry() {
  return (
    <div data-figma="skeleton-row" className="flex w-[760px] bg-border">
      <SkeletonRow />
    </div>
  );
}
