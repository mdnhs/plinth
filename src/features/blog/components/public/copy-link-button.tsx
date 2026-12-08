// client: copying to the clipboard and the copied toast need the browser.
"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/button";
import { CopiedToast } from "@/shared/ui/copied-toast";

/**
 * "Copy link" (BLG-069): copies the canonical post URL and shows the shared copied toast "Link copied" for 2 s
 * (bottom centre). When the Clipboard API is refused, the URL appears in a read-only field, selected, so the reader
 * can copy it by hand. The post page's only client island (BLG-088).
 */
export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (fallback) field.current?.select();
  }, [fallback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFallback(false);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      if (fallback) field.current?.select();
      else setFallback(true);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        trailingIcon="arrow-right-02"
        data-slot="share-copy"
        // The drawn width (`2019:3184`): Chrome sets the fixed label 0.7px narrower than Figma.
        className="w-[114px]"
        onClick={() => void copy()}
      >
        Copy link
      </Button>
      {fallback ? (
        <input
          ref={field}
          readOnly
          value={url}
          aria-label="Post link"
          data-slot="share-copy-fallback"
          onFocus={(event) => event.currentTarget.select()}
          className="h-10 min-w-0 flex-1 basis-full rounded-md border border-input bg-background px-space-3 text-body-small text-foreground outline-none focus-visible:ring-focus"
        />
      ) : null}
      {copied ? (
        <div
          data-slot="share-copied"
          className="pointer-events-none fixed bottom-space-6 left-1/2 z-50 -translate-x-1/2"
        >
          <CopiedToast message="Link copied" />
        </div>
      ) : null}
    </>
  );
}
