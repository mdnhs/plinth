// client: the gallery holds the controlled value of the live group
"use client";

import { useState } from "react";
import { Radio, RadioGroup } from "@/shared/ui/radio";

// Figma Radio 115:759: two 74x22 rows (Unchecked 115:753, Checked 115:756) with the label "Degree".
const noop = () => {};

export function RadioEntry() {
  const [live, setLive] = useState("bachelor");
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="radio-unchecked" className="flex w-[74px]">
        <RadioGroup value="" onValueChange={noop} label="Degree">
          <Radio value="degree" label="Degree" />
        </RadioGroup>
      </div>
      <div data-figma="radio-checked" className="flex w-[74px]">
        <RadioGroup value="degree" onValueChange={noop} label="Degree">
          <Radio value="degree" label="Degree" />
        </RadioGroup>
      </div>
      <div data-figma="radio-disabled">
        <RadioGroup value="" onValueChange={noop} label="Disabled">
          <Radio value="degree" label="Degree" disabled />
        </RadioGroup>
      </div>
      <div data-figma="radio-live">
        <RadioGroup value={live} onValueChange={setLive} label="Degree level">
          <Radio value="bachelor" label="Bachelor" />
          <Radio value="master" label="Master" />
          <Radio value="phd" label="PhD" />
        </RadioGroup>
      </div>
    </div>
  );
}
