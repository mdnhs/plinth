// client: the gallery passes an onRemove handler to the chip
"use client";

import { Chip } from "@/shared/ui/chip";

// Figma Chip 87:725 (77x26, "Next.js", removable). The label is wrapped in a 43px box, the whole-pixel
// width Figma gives the text (Chrome's is fractional), so the chip is 77 wide like the node.
export function ChipEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="chip" className="inline-flex bg-border">
        <Chip onRemove={() => {}}>
          <span className="inline-block min-w-[43px]">Next.js</span>
        </Chip>
      </div>
      <div data-figma="chip-static" className="inline-flex">
        <Chip>Next.js</Chip>
      </div>
    </div>
  );
}
