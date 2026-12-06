import type { ReactNode } from "react";
import { DividerHatch } from "@/shared/ui/divider-hatch";

/**
 * One full-width page row of the public frames (`Row / …`), transparent outside the column so the page stripes
 * (`PageStripes`, site layout) show from `lg`; the `Inner (max-w-4xl 896)` column is `background` with 1px `border` sides
 * from `lg` (full width at 768 and 390). `bordered` adds the row's full-width bottom rule.
 */
export function PageRow({
  slot,
  bordered = false,
  className = "",
  children,
}: {
  slot: string;
  bordered?: boolean;
  /** Classes of the inner column (padding, layout). */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-slot={`${slot}-row`}
      className={`relative w-full ${bordered ? "border-b border-border" : ""}`}
    >
      <div
        data-slot={`${slot}-inner`}
        className={`relative mx-auto w-full max-w-[896px] bg-background lg:border-x lg:border-border ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

/** The full-width `Divider / Hatch` row between page rows (`2019:1880`); it covers the stripes. */
export function HatchRow({ slot }: { slot: string }) {
  return (
    <div data-slot={slot} className="relative w-full">
      <DividerHatch />
    </div>
  );
}
