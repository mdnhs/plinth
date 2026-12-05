import { cn } from "@/shared/lib/utils";

/**
 * The page's 28px diagonal hatch stripes flanking the 896 column from `lg` (1440: x 244 / 1168, 1920: x 484 / 1408;
 * Figma `Background / side stripes` `2019:909` / `54:3703`, one strip over the whole page height); the 768 and 390
 * page frames hide them. Each full-width row draws its own part (`absolute`, its height) so the strip runs through
 * the navbar row and the hero without a gap.
 */
export function HatchStripes({ slot }: { slot: string }) {
  return (
    <>
      {(["left", "right"] as const).map((side) => (
        <div
          key={side}
          aria-hidden="true"
          data-slot={`${slot}-${side}`}
          className={cn(
            "pointer-events-none absolute inset-y-0 hidden w-7 border-border bg-muted/40 lg:block",
            side === "left"
              ? "left-[calc(50%-476px)] border-l"
              : "right-[calc(50%-476px)] border-r",
          )}
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, var(--border-strong) 0 1px, transparent 1px 8px)",
          }}
        />
      ))}
    </>
  );
}
