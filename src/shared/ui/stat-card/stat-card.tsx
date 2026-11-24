import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

type StatCardProps = {
  label: string;
  value: string | number;
  /** Figma "Hint" (e.g. "Oldest waiting 2 days"); the node has no delta element. */
  hint?: string;
  /** Figma "Icon" slot, an 18px icon in `muted-foreground`. */
  icon?: IconName;
};

/*
 * Figma Stat Card 85:689 (260x128): `card` fill, 1px `border`, radius xl (14), padding 20, gap 8. Top row
 * (gap 8): Label/Small label in `muted-foreground` (18 line) and the 18px icon; then the value in
 * Heading/H2 (30 Bricolage Bold, 36 line, pinned) and the hint in Caption (16 line, pinned). It fills its
 * container (Figma 260: "rows of 2-4"). The prop is named `hint` after the layer; there is no `delta`.
 */
export function StatCard({ label, value, hint, icon }: StatCardProps) {
  return (
    <div
      data-slot="stat-card"
      className="flex w-full flex-col items-start gap-space-2 rounded-xl border border-border bg-card p-space-5"
    >
      <div className="flex w-full items-center gap-space-2 overflow-clip">
        <p
          data-slot="stat-card-label"
          className="min-w-px flex-1 text-label-small leading-[18px] text-muted-foreground"
        >
          {label}
        </p>
        {icon ? (
          <span data-slot="stat-card-icon" className="flex shrink-0 text-muted-foreground">
            <Icon name={icon} size={18} />
          </span>
        ) : null}
      </div>
      <p
        data-slot="stat-card-value"
        className="text-heading-h2 leading-9 whitespace-nowrap text-foreground"
      >
        {value}
      </p>
      {hint ? (
        <p
          data-slot="stat-card-hint"
          className="w-full text-caption leading-4 text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
