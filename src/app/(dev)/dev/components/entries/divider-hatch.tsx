import { DividerHatch } from "@/shared/ui/divider-hatch";

// Figma frame is 1920px wide (Fill width of a page).
export function DividerHatchEntry() {
  return (
    <div data-figma="divider-hatch" className="w-[1920px]">
      <DividerHatch />
    </div>
  );
}
