import type { HeatLevel } from "../../schemas/github";
import { HEAT_FILL } from "../../lib/heatmap";

const LEVELS: HeatLevel[] = [0, 1, 2, 3, 4];

/**
 * The legend `34:620` (152x16): "Less", a 2px spacer, the five 12px swatches, a 2px spacer, "More", 4px apart
 * (Caption, `muted-foreground`). At least the drawn 152 (Chrome sets "Less" and "More" about 1px narrower; the
 * swatches and "More" keep their drawn x from the right). Decorative next to the caption, so it is hidden from
 * assistive tech (GHB-063).
 */
export function HeatmapLegend() {
  return (
    <div
      aria-hidden="true"
      data-slot="heatmap-legend"
      className="flex min-w-[152px] shrink-0 items-center justify-end gap-space-1 text-caption leading-4 whitespace-nowrap text-muted-foreground"
    >
      <span>Less</span>
      <span className="h-px w-[2px]" />
      {LEVELS.map((level) => (
        <span
          key={level}
          data-slot="heatmap-swatch"
          data-level={level}
          className={`size-3 rounded-xs ${HEAT_FILL[level]}`}
        />
      ))}
      <span className="h-px w-[2px]" />
      <span>More</span>
    </div>
  );
}
