// client: moves focus to the main landmark when activated (needed across browsers and jsdom)
"use client";

export const MAIN_ID = "main-content";

/**
 * First focusable element in the admin layout (ADM-070, ADM-072; Figma Skip link 64:1498 / 64:1509):
 * visually hidden until keyboard-focused, then reveals a Primary-Focus-styled link at (16, 12) that
 * moves focus to `<main>`.
 */
export function SkipLink({ targetId = MAIN_ID }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      onClick={(event) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        event.preventDefault();
        target.focus();
      }}
      className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-space-3 focus-visible:left-space-4 focus-visible:z-50 focus-visible:inline-flex focus-visible:items-center focus-visible:justify-center focus-visible:rounded-md focus-visible:bg-primary focus-visible:px-space-4 focus-visible:py-space-2-5 focus-visible:text-label-small focus-visible:whitespace-nowrap focus-visible:text-primary-foreground focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-none focus-visible:focus-forced"
    >
      Skip to content
    </a>
  );
}
