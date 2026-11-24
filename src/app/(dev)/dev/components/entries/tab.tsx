// client: the gallery holds the controlled value of the live tabs
"use client";

import { useState } from "react";
import { Tab, Tabs } from "@/shared/ui/tab";

// Figma label boxes are whole pixels; Chrome's are fractional (the Default tab is 49.86 wide, Active 50.47), so the
// node width 51 is pinned as the tab's min width in the frame (docs/figma-issues.md).
const pin = "[&_[role=tab]]:min-w-[51px]";
const noop = () => {};

// Figma Tab 85:688: State=Default 85:680 (51x42) and State=Active 85:684 (51x43), label "All" with the count "12".
// Each node sits in its own one-tab tablist (a tab needs one); the tablist adds no size.
export function TabEntry() {
  const [live, setLive] = useState("all");
  const [fallback, setFallback] = useState("none");
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="tab-default" className={`flex w-fit ${pin}`}>
        <Tabs value="other" onValueChange={noop} label="Default">
          <Tab value="all" count={12}>
            All
          </Tab>
        </Tabs>
      </div>
      <div data-figma="tab-active" className={`flex w-fit ${pin}`}>
        <Tabs value="all" onValueChange={noop} label="Active">
          <Tab value="all" count={12}>
            All
          </Tab>
        </Tabs>
      </div>
      <div data-figma="tab-fallback" className="flex w-fit">
        <Tabs value={fallback} onValueChange={setFallback} label="Nothing selected yet">
          <Tab value="first">First</Tab>
          <Tab value="second">Second</Tab>
        </Tabs>
      </div>
      <div data-figma="tab-live" className="flex w-fit">
        <Tabs value={live} onValueChange={setLive} label="Messages">
          <Tab value="all" count={12}>
            All
          </Tab>
          <Tab value="unread" count={3}>
            Unread
          </Tab>
          <Tab value="archived">Archived</Tab>
        </Tabs>
      </div>
    </div>
  );
}
