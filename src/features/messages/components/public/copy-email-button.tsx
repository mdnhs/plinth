// client: copies the address to the clipboard and announces it
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";

/**
 * Copy (MSG-071, Figma Button / Copy email `64:1210`: Outline, 90x40, trailing copy-01 16). Pressed, it copies the
 * address, turns to "Copied" with a tick for 2 s and announces "Email copied" politely. When the clipboard is refused it
 * selects the address (the `targetId` element) and says "Press Ctrl+C to copy".
 */
export function CopyEmailButton({ email, targetId }: { email: string; targetId: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const statusId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = async () => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(email);
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), 2000);
    } catch {
      const target = document.getElementById(targetId);
      const selection = window.getSelection();
      if (target && selection) {
        const range = document.createRange();
        range.selectNodeContents(target);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      setState("failed");
    }
  };

  return (
    <>
      <Button
        variant="outline"
        data-slot="lets-talk-copy"
        trailingIcon={state === "copied" ? "tick-02" : "copy-01"}
        onClick={() => void copy()}
        className="min-w-[90px] shrink-0"
      >
        {state === "copied" ? "Copied" : "Copy"}
      </Button>
      <span id={statusId} role="status" className="sr-only">
        {state === "copied" ? "Email copied" : state === "failed" ? "Press Ctrl+C to copy" : ""}
      </span>
    </>
  );
}
