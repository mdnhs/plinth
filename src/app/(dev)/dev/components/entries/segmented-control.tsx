// client: the gallery holds the controlled value of the controls
"use client";

import { useState } from "react";
import { SegmentedControl } from "@/shared/ui/segmented-control";

// Figma Segmented Control 115:788 (320x40): Active=1 115:767, Active=2 115:774, Active=3 115:781 with the
// options All / Published / Drafts.
const options = [
  { value: "all", label: "All" },
  { value: "published", label: "Published" },
  { value: "drafts", label: "Drafts" },
];
const noop = () => {};

export function SegmentedControlEntry() {
  const [live, setLive] = useState("all");
  return (
    <div className="flex flex-col items-start gap-space-4">
      {["all", "published", "drafts"].map((value, i) => (
        <div key={value} data-figma={`segmented-control-${i + 1}`} className="flex w-[320px]">
          <SegmentedControl options={options} value={value} onValueChange={noop} label="Posts" />
        </div>
      ))}
      <div data-figma="segmented-control-two" className="flex w-[320px]">
        <SegmentedControl options={options.slice(0, 2)} value="all" onValueChange={noop} />
      </div>
      <div data-figma="segmented-control-live" className="flex w-[320px]">
        <SegmentedControl options={options} value={live} onValueChange={setLive} label="Filter" />
      </div>
    </div>
  );
}
