// client: the live instance is mounted on demand
"use client";

import { useState } from "react";
import { BackToTop } from "@/shared/ui/back-to-top";
import { Button } from "@/shared/ui/button";

/*
 * Figma Back to Top 150:549 (83x78) on the canvas grey (`border`, #e4e4e7). The static instance is taken out
 * of its fixed position and forced visible with the tooltip shown (fixture only); the tooltip is pinned to
 * Figma's whole-pixel 83 (Chrome's Caption text is 62.x wide), which centres the 44px button at x 19.5 as in
 * Figma. The live instance (fixed bottom-right of the viewport) is mounted on demand so it does not float
 * over the other entries' screenshots.
 */
const force =
  "[&_[data-slot=back-to-top]]:relative! [&_[data-slot=back-to-top]]:inset-auto! [&_[data-slot=back-to-top]]:visible! [&_[data-slot=back-to-top]]:opacity-100! [&_[data-slot=back-to-top-tooltip]]:visible! [&_[data-slot=back-to-top-tooltip]]:opacity-100! [&_[data-slot=back-to-top-tooltip]]:w-[83px]";

export function BackToTopEntry() {
  const [live, setLive] = useState(false);
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="back-to-top"
        className={`flex h-[78px] w-[83px] items-end justify-center overflow-hidden bg-border ${force}`}
      >
        <BackToTop />
      </div>
      <Button variant="outline" aria-pressed={live} onClick={() => setLive((v) => !v)}>
        {live ? "Unmount the live Back to Top" : "Mount the live Back to Top"}
      </Button>
      {live ? <BackToTop /> : null}
    </div>
  );
}
