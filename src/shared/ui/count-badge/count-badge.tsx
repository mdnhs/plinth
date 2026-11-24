type CountBadgeProps = {
  tone: "brand" | "neutral";
  count: number;
};

/*
 * Figma Badge / Count 115:793 (Brand 115:789, Neutral 115:791, 20x18 with one digit): pill (radius-full),
 * min width 18, padding 1 / 6, Label/Badge (12 Bold, 16 line). Brand = `success-strong` fill with
 * `primary-foreground` text (needs attention); Neutral = `muted` with `muted-foreground` (totals). Figma has
 * no cap or 99+ form: the number is shown as given and the pill grows; format large counts at the call site.
 * The badge has no name of its own: the surrounding control or text says what is counted.
 */
export function CountBadge({ tone, count }: CountBadgeProps) {
  return (
    <span
      data-slot="count-badge"
      data-tone={tone}
      className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-space-1-5 py-px text-label-badge whitespace-nowrap forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText] ${
        tone === "brand"
          ? "bg-success-strong text-primary-foreground"
          : "bg-muted text-muted-foreground"
      }`}
    >
      {count}
    </span>
  );
}
