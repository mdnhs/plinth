// client: list row pieces used inside the client list (selection checkbox, row menu, reorder controls)
"use client";

import Image from "next/image";
import Link from "next/link";
import { mediaUrl } from "@/features/content-editor/client";
import type { MediaVariant } from "@/server/db/schema";
import { Checkbox } from "@/shared/ui/checkbox";
import { Icon } from "@/shared/ui/icon/icon";
import type { AdminProjectListItem } from "../../schemas/project";
import type { RowMenuProject } from "./row-menu";

/** The smallest cover variant at least `min` px wide (2x of the drawn thumbnail), else the largest, else the key. */
export function coverVariantKey(
  key: string | null,
  variants: readonly MediaVariant[],
  min: number,
): string | null {
  if (!key) return null;
  const sorted = [...variants].sort((a, b) => a.width - b.width);
  return sorted.find((v) => v.width >= min)?.key ?? sorted.at(-1)?.key ?? key;
}

export function coverThumbUrl(
  base: string | null,
  item: Pick<AdminProjectListItem["editing"], "coverKey" | "coverVariants">,
  min: number,
): string | null {
  return mediaUrl(base, coverVariantKey(item.coverKey, item.coverVariants, min));
}

/**
 * The cover thumbnail (`94:2199`, 72x44, radius sm) or, without a cover, the dashed image tile (`94:2337`: `muted`,
 * 1px dashed `border-strong`, 18px image-01). The grid card uses the 64px square of `109:5129` (radius lg).
 */
export function CoverThumb({ url, shape }: { url: string | null; shape: "row" | "card" }) {
  const box = shape === "row" ? "h-[44px] w-[72px] rounded-sm" : "size-16 rounded-lg";
  if (!url) {
    return (
      <span
        data-slot="project-thumb"
        data-empty
        className={`flex shrink-0 items-center justify-center border border-dashed border-border-strong bg-muted text-muted-foreground ${box}`}
      >
        <Icon name="image-01" size={18} />
      </span>
    );
  }
  return (
    <Image
      data-slot="project-thumb"
      src={url}
      alt=""
      width={shape === "row" ? 72 : 64}
      height={shape === "row" ? 44 : 64}
      unoptimized
      className={`shrink-0 bg-muted object-cover ${box}`}
    />
  );
}

/** Stack tags `94:2206`: the first 2 items (`muted`, radius xs, padding 2/6, Caption) and "+N", or "—". */
export function StackTags({ stack }: { stack: readonly string[] }) {
  if (stack.length === 0)
    return <span className="text-caption leading-4 text-muted-foreground">—</span>;
  const shown = stack.slice(0, 2);
  const more = stack.length - shown.length;
  return (
    <>
      {shown.map((item) => (
        <span
          key={item}
          data-slot="project-tag"
          className="shrink-0 truncate rounded-xs bg-muted px-space-1-5 py-space-0-5 text-caption leading-4 text-foreground"
        >
          {item}
        </span>
      ))}
      {more > 0 ? (
        <span className="shrink-0 text-caption leading-4 text-muted-foreground">
          +{more}
          <span className="sr-only"> more: {stack.slice(2).join(", ")}</span>
        </span>
      ) : null}
    </>
  );
}

/** "On homepage" (`94:2203`): 1px `border`, radius xs, padding 2/6, Caption `muted-foreground`. */
export function HomepageBadge() {
  return (
    <span
      data-slot="project-homepage-badge"
      className="shrink-0 rounded-xs border border-border px-space-1-5 py-space-0-5 text-caption leading-4 text-muted-foreground"
    >
      On homepage
    </span>
  );
}

/** The draft warning line (`94:2345`): 14px alert-circle, gap 4, Caption `destructive`. */
export function WarningLine({ text }: { text: string }) {
  return (
    <span
      data-slot="project-warning"
      className="flex items-center gap-space-1 text-caption leading-4 text-destructive"
    >
      <Icon name="alert-circle" size={14} className="shrink-0" />
      {text}
    </span>
  );
}

export function SelectBox({
  name,
  checked,
  onChange,
}: {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span data-slot="project-select" className="flex w-[18px] shrink-0">
      <Checkbox checked={checked} onCheckedChange={onChange} label={`Select ${name}`} labelHidden />
    </span>
  );
}

export const ICON_BUTTON =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/** "Continue →" (`94:2360`): the outline button to a failing draft's editor. */
export function ContinueLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={`/admin/projects/${id}`}
      aria-label={`Continue ${name}`}
      data-slot="project-continue"
      className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-space-2 rounded-md border border-input bg-background px-space-4 py-space-2-5 text-label-small leading-[18px] text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus"
    >
      Continue
      <Icon name="arrow-right-02" size={16} />
    </Link>
  );
}

/** The menu's view of a list row (View on site follows the published columns). */
export function menuProject(item: AdminProjectListItem): RowMenuProject {
  return {
    id: item.id,
    name: item.editing.name || "Untitled project",
    status: item.status,
    version: item.version,
    liveSlug: item.published.slug,
    showCaseStudy: item.published.showCaseStudy,
    hasDraft: item.hasDraft,
  };
}

/**
 * Reorder mode's keyboard buttons (OD-143, undrawn): Move up / Move down in the actions column, 44px outline icon
 * buttons. The move that cannot happen at a list end is `aria-disabled` (not `disabled`, so focus stays on it).
 */
export function MoveButtons({
  name,
  index,
  count,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
}) {
  const atTop = index === 0;
  const atBottom = index === count - 1;
  return (
    <>
      <button
        type="button"
        aria-label={`Move ${name} up`}
        aria-disabled={atTop || undefined}
        data-slot="project-move-up"
        onClick={() => {
          if (!atTop) onMove(-1);
        }}
        className={ICON_BUTTON}
      >
        <Icon name="arrow-up-01" size={22} />
      </button>
      <button
        type="button"
        aria-label={`Move ${name} down`}
        aria-disabled={atBottom || undefined}
        data-slot="project-move-down"
        onClick={() => {
          if (!atBottom) onMove(1);
        }}
        className={ICON_BUTTON}
      >
        <Icon name="arrow-down-01" size={22} />
      </button>
    </>
  );
}
