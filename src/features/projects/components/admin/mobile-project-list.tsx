// client: segmented filter, long-press/keyboard reorder and the actions sheet of the mobile project list (PRJ-050, PRJ-051)
"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Icon } from "@/shared/ui/icon/icon";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { StatusBadge } from "@/shared/ui/status-badge";
import { draftWarning, type ListTab } from "../../lib/admin";
import { projectHost } from "../../lib/format";
import type { AdminProjectListItem } from "../../schemas/project";
import { coverThumbUrl, menuProject } from "./list-parts";
import { MobileActionsSheet } from "./mobile-actions-sheet";
import type { ProjectAction } from "./row-menu";

export type MobileProjectListProps = {
  /** Every project, in order (reorder works on the full list). */
  items: AdminProjectListItem[];
  /** The projects the current filter shows. */
  shown: AdminProjectListItem[];
  counts: { all: number; published: number; drafts: number };
  tab: ListTab;
  onTabChange: (tab: ListTab) => void;
  /** The All filter (a desktop `?q=` is ignored on mobile). */
  reorderable: boolean;
  storagePublicBaseUrl: string | null;
  /** The shared empty state (first run, empty tab), shown in a card. */
  empty: ReactNode;
  onPreview: (items: AdminProjectListItem[]) => void;
  onCommit: (next: AdminProjectListItem[], previous: AdminProjectListItem[]) => void;
  onDone: (action: ProjectAction) => void;
};

const nameOf = (item: AdminProjectListItem) => item.editing.name || "Untitled project";

/** Thumbnail `109:5114` / `109:5129`: 64px, radius lg; without a cover the `muted` tile with the 22px image-01. */
function Thumb({ url }: { url: string | null }) {
  if (!url) {
    return (
      <span
        data-slot="project-mobile-thumb"
        data-empty
        className="flex size-16 items-center justify-center rounded-lg bg-muted text-muted-foreground"
      >
        <Icon name="image-01" size={22} />
      </span>
    );
  }
  return (
    <Image
      data-slot="project-mobile-thumb"
      src={url}
      alt=""
      width={64}
      height={64}
      unoptimized
      draggable={false}
      className="size-16 rounded-lg bg-muted object-cover"
    />
  );
}

/**
 * Mobile — Projects `109:5057` (PRJ-050): the segmented filter `All · N / Published · N / Drafts · N` (`?tab=`), one
 * card per project (`109:5128`: `card`, 1px `border`, radius xl, padding 10/8/10/10, gap 12; the 64px thumbnail, the
 * Stack (gap 4) with the name Label/Strong, the mono host (Mono/Small `muted-foreground`) and the Status badge; the
 * 40px ⋯). A never-published draft that fails a blocking check (`109:5113`) has the `destructive-border` and the
 * warning line (Caption `destructive`) in place of the host. No checkboxes or bulk actions. A long press on a card
 * lifts it for dragging; the thumbnail is the keyboard handle ("Reorder <Name>": Space, arrows, Space, Escape). The
 * hint (Experience look, OD-144) shows only while reordering is possible. The app bar (+) is the shell's.
 */
export function MobileProjectList({
  items,
  shown,
  counts,
  tab,
  onTabChange,
  reorderable,
  storagePublicBaseUrl,
  empty,
  onPreview,
  onCommit,
  onDone,
}: MobileProjectListProps) {
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  // The ⋯ button that opened the sheet, so closing it returns focus there (Task 5 review M2).
  const sheetOpener = useRef<HTMLElement | null>(null);
  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: nameOf,
    onPreview,
    onCommit,
    disabled: !reorderable,
  });
  const sheetItem = items.find((i) => i.id === sheetFor) ?? null;
  const { bindTouchArea } = reorder;

  return (
    <div data-testid="project-mobile-list" className="flex flex-col gap-space-4">
      <h1 className="sr-only">Projects</h1>
      <div data-slot="project-mobile-filter" className="[&_[role=radiogroup]]:w-full">
        <SegmentedControl
          label="Filter projects"
          value={tab}
          onValueChange={(v) => onTabChange(v as ListTab)}
          options={[
            { value: "all", label: `All · ${counts.all}` },
            { value: "published", label: `Published · ${counts.published}` },
            { value: "drafts", label: `Drafts · ${counts.drafts}` },
          ]}
        />
      </div>

      <p className="sr-only" aria-live="polite">
        {reorder.announcement}
      </p>

      {shown.length > 0 ? (
        <ul aria-label="Projects" ref={bindTouchArea} className="flex flex-col gap-space-4">
          {shown.map((item) => {
            const name = nameOf(item);
            const warning = draftWarning(item);
            const host = projectHost(item.editing.liveUrl);
            const moving = reorder.movingId === item.id;
            return (
              <li
                key={item.id}
                ref={reorder.register(item.id)}
                data-testid="project-mobile-card"
                data-warning={warning ? true : undefined}
                data-moving={moving || undefined}
                onPointerDown={(e) => {
                  if ((e.target as HTMLElement).closest("[data-no-long-press]")) return;
                  reorder.onLongPressPointerDown(item.id, e);
                }}
                // A link or image would start the browser's own drag and cancel the pointer move.
                onDragStart={(e) => e.preventDefault()}
                // Android's long-press menu would cover a held or lifted card (a ref: state lags the press).
                onContextMenu={(e) => reorder.onContextMenu(e)}
                className="relative flex items-center gap-space-3 rounded-xl border border-border bg-card py-space-2-5 pr-space-2 pl-space-2-5 select-none [-webkit-touch-callout:none] has-[a:focus-visible]:ring-focus data-[moving]:z-10 data-[moving]:border-accent-500 data-[moving]:shadow-lg data-[warning]:border-destructive-border"
              >
                {/* The thumbnail is the keyboard handle: a transparent button over it. */}
                <div className="relative flex shrink-0">
                  <Thumb url={coverThumbUrl(storagePublicBaseUrl, item.editing, 128)} />
                  <button
                    type="button"
                    aria-label={`Reorder ${name}`}
                    aria-pressed={reorder.keyboardId === item.id}
                    disabled={!reorderable}
                    data-slot="project-mobile-card-handle"
                    onKeyDown={(e) => reorder.onHandleKeyDown(item.id, e)}
                    className="absolute inset-0 z-10 cursor-grab rounded-lg outline-none focus-visible:ring-focus disabled:cursor-default"
                  />
                </div>
                <div
                  data-slot="project-mobile-card-stack"
                  className="flex min-w-px flex-1 flex-col items-start gap-space-1"
                >
                  <Link
                    href={`/admin/projects/${item.id}`}
                    data-slot="project-mobile-card-link"
                    className="max-w-full truncate text-label-strong leading-[19px] text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {name}
                  </Link>
                  {warning ? (
                    <span
                      data-slot="project-mobile-card-warning"
                      className="max-w-full truncate text-caption leading-4 text-destructive"
                    >
                      {warning}
                    </span>
                  ) : host ? (
                    <span
                      data-slot="project-mobile-card-host"
                      className="max-w-full truncate text-mono-small leading-4 text-muted-foreground"
                    >
                      {host}
                    </span>
                  ) : null}
                  <StatusBadge status={item.status} />
                </div>
                <button
                  type="button"
                  aria-label={`More actions for ${name}`}
                  data-slot="project-mobile-card-more"
                  data-no-long-press
                  onClick={(event) => {
                    sheetOpener.current = event.currentTarget;
                    setSheetFor(item.id);
                  }}
                  className="relative z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none after:absolute after:-inset-0.5 hover:bg-surface-subtle focus-visible:ring-focus"
                >
                  <Icon name="more-horizontal" size={22} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {empty ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">{empty}</div>
      ) : null}

      {reorderable && items.length > 1 ? (
        <p
          data-slot="project-mobile-hint"
          className="flex items-center gap-space-1-5 pl-space-1 text-caption leading-4 text-muted-foreground"
        >
          <Icon name="drag-drop-vertical" size={16} className="shrink-0" />
          Long-press a card to reorder
        </p>
      ) : null}

      <MobileActionsSheet
        project={sheetItem ? menuProject(sheetItem) : null}
        host={sheetItem ? projectHost(sheetItem.editing.liveUrl) : null}
        open={sheetFor !== null}
        onOpenChange={(open) => !open && setSheetFor(null)}
        returnFocus={() => sheetOpener.current}
        onDone={(action) => {
          setSheetFor(null);
          onDone(action);
        }}
      />
    </div>
  );
}
