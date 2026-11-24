// client: the gallery holds the controlled state of the switches
"use client";

import { useState } from "react";
import { Switch } from "@/shared/ui/switch";

// Figma Switch 74:653: State=On 74:649 and State=Off 74:651, both 36x20 (exported 36x21: 1px of thumb
// shadow bleed below the track). The node has no label, so the baseline frames are 36x21 boxes around the
// track; the label sits outside the frame (the screenshot clips to the frame). The field is top-aligned in the
// frame only: in use the 20px track is centred on the 22px label line (y = 1). Disabled has no node.
export function SwitchEntry() {
  const [live, setLive] = useState(false);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="switch-on" className="flex h-[21px] w-9 [&>div]:items-start">
        <Switch checked onCheckedChange={() => {}} label="Notifications" />
      </div>
      <div data-figma="switch-off" className="flex h-[21px] w-9 [&>div]:items-start">
        <Switch checked={false} onCheckedChange={() => {}} label="Notifications" />
      </div>
      <div data-figma="switch-disabled">
        <Switch checked={false} onCheckedChange={() => {}} label="Notifications" disabled />
      </div>
      <div data-figma="switch-disabled-on">
        <Switch checked onCheckedChange={() => {}} label="Notifications" disabled />
      </div>
      <div data-figma="switch-live">
        <Switch checked={live} onCheckedChange={setLive} label="Email me about replies" />
      </div>
    </div>
  );
}
