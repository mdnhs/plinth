// client: the gallery holds the controlled state of the live checkbox
"use client";

import { useState } from "react";
import { Checkbox } from "@/shared/ui/checkbox";

// Figma Checkbox 115:752: four 142x22 rows (Unchecked, Checked, Indeterminate, Disabled) with the label
// "Keep me signed in" (a 116 px text box in Figma; Chrome's is fractional, the frame pins 142).
const noop = () => {};

export function CheckboxEntry() {
  const [live, setLive] = useState<boolean | "indeterminate">("indeterminate");
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="checkbox-unchecked" className="flex w-[142px]">
        <Checkbox checked={false} onCheckedChange={noop} label="Keep me signed in" />
      </div>
      <div data-figma="checkbox-checked" className="flex w-[142px]">
        <Checkbox checked onCheckedChange={noop} label="Keep me signed in" />
      </div>
      <div data-figma="checkbox-indeterminate" className="flex w-[142px]">
        <Checkbox checked="indeterminate" onCheckedChange={noop} label="Keep me signed in" />
      </div>
      <div data-figma="checkbox-disabled" className="flex w-[142px]">
        <Checkbox checked={false} onCheckedChange={noop} label="Keep me signed in" disabled />
      </div>
      <div data-figma="checkbox-disabled-checked">
        <Checkbox checked onCheckedChange={noop} label="Keep me signed in" disabled />
      </div>
      <div data-figma="checkbox-live">
        <Checkbox checked={live} onCheckedChange={(c) => setLive(c)} label="Select all" />
      </div>
    </div>
  );
}
