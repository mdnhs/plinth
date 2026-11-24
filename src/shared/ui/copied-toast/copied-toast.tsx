import { Icon } from "@/shared/ui/icon/icon";

/*
 * Figma Toast / Copied 59:459 (216x46): primary surface, radius lg, shadow-lg, padding 12/18/12/14,
 * gap 10, a 22px accent-500 circle with a 14px tick in `background`, Label/Small primary-foreground text.
 * pr-[18px] and size-[22px] are Figma literals outside the scale (docs/figma-issues.md, "Toast non-token sizes").
 * Presentational only: showing it for ~2s bottom-center is the caller's job.
 */
export function CopiedToast({ message = "Email copied to clipboard" }: { message?: string }) {
  return (
    <div
      role="status"
      className="inline-flex items-center gap-space-2-5 rounded-lg bg-primary py-space-3 pr-[18px] pl-space-3-5 text-label-small text-primary-foreground shadow-lg"
    >
      <span className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-accent-500 text-background">
        <Icon name="tick-02" size={14} />
      </span>
      <span>{message}</span>
    </div>
  );
}
