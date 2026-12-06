// client: segmented filter, long-press/keyboard reorder and the actions sheet of the mobile role list (EXP-050, EXP-051)
"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { mediaUrl } from "@/features/content-editor/client";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Icon } from "@/shared/ui/icon/icon";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { StatusBadge } from "@/shared/ui/status-badge";
import { formatMonth } from "../../lib/period";
import type { ListTab } from "../../lib/admin";
import type { AdminExperienceListItem } from "../../schemas/experience";
import { LogoTile, logoVariantKey } from "./logo-tile";
import { MobileActionsSheet } from "./mobile-actions-sheet";
import type { RoleAction } from "./row-menu";

export type MobileExperienceListProps = {
  /** Every role, in order (reorder works on the full list). */
  items: AdminExperienceListItem[];
  /** The roles the current filter shows. */
  shown: AdminExperienceListItem[];
  counts: { all: number; published: number; drafts: number };
  tab: ListTab;
  onTabChange: (tab: ListTab) => void;
  /** All tab without a search (OD-99). */
  reorderable: boolean;
  storagePublicBaseUrl: string | null;
  /** The shared empty state (no roles, empty tab, no search match; OD-113), shown in a card. */
  empty: ReactNode;
  onPreview: (items: AdminExperienceListItem[]) => void;
  onCommit: (next: AdminExperienceListItem[], previous: AdminExperienceListItem[]) => void;
  onDone: (action: RoleAction) => void;
};

function Period({ item }: { item: AdminExperienceListItem }) {
  if (!item.startMonth) return <span className="text-muted-foreground">—</span>;
  return (
    <span>
      {formatMonth(item.startMonth)} –{" "}
      {item.isCurrent || !item.endMonth ? (
        <span className="font-semibold text-brand-foreground">Present</span>
      ) : (
        formatMonth(item.endMonth)
      )}
    </span>
  );
}

/**
 * Mobile — Experience `108:5117` (EXP-050): the segmented filter `All · N / Published · N / Drafts · N` (`?tab=`),
 * one card per role (`108:5173`: `card`, 1px `border`, radius xl, padding 14/8/14/14, gap 10; Top 44px logo, role
 * Label/Strong, company Caption, the 40px ⋯; Bottom 56px inset: period Caption with "Present" in `brand-foreground`
 * and the Status badge) and the hint (only while reordering is on). A long press on a card lifts it for dragging; the
 * logo is the keyboard handle ("Reorder <role>": Space, arrows, Space, Escape). The app bar (+) is the shell's
 * (`mobileTrailingForPath`).
 */
export function MobileExperienceList({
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
}: MobileExperienceListProps) {
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  // The ⋯ button that opened the sheet, so closing it returns focus there.
  const sheetOpener = useRef<HTMLElement | null>(null);
  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: (item) => item.role || item.company || "Untitled role",
    onPreview,
    onCommit,
    disabled: !reorderable,
  });
  const sheetRole = items.find((i) => i.id === sheetFor) ?? null;
  const { bindTouchArea } = reorder;

  return (
    <div data-testid="experience-mobile-list" className="flex flex-col gap-space-4">
      <h1 className="sr-only">Experience</h1>
      <div data-slot="experience-mobile-filter" className="[&_[role=radiogroup]]:w-full">
        <SegmentedControl
          label="Filter roles"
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

      <ul aria-label="Roles" ref={bindTouchArea} className="flex flex-col gap-space-4">
        {shown.map((item) => {
          const label = item.role || item.company || "Untitled role";
          const logo = mediaUrl(
            storagePublicBaseUrl,
            logoVariantKey(item.logoKey, item.logoVariants, 88),
          );
          const moving = reorder.movingId === item.id;
          return (
            <li
              key={item.id}
              ref={reorder.register(item.id)}
              data-testid="experience-mobile-card"
              data-moving={moving || undefined}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("[data-no-long-press]")) return;
                reorder.onLongPressPointerDown(item.id, e);
              }}
              // A link or image would start the browser's own drag and cancel the pointer move.
              onDragStart={(e) => e.preventDefault()}
              // Android's long-press menu would cover a held or lifted card (a ref: state lags the press).
              onContextMenu={(e) => reorder.onContextMenu(e)}
              className="relative flex flex-col gap-space-2-5 rounded-xl border border-border bg-card py-[14px] pr-space-2 pl-[14px] select-none [-webkit-touch-callout:none] has-[a:focus-visible]:ring-focus data-[moving]:z-10 data-[moving]:border-accent-500 data-[moving]:shadow-lg"
            >
              <div data-slot="experience-mobile-card-top" className="flex items-center gap-space-3">
                {/* The logo is the keyboard handle: a transparent button over the tile (its initials are not part of
                    the button's name). */}
                <div className="relative flex shrink-0">
                  <LogoTile company={item.company} logoUrl={logo} size={44} />
                  <button
                    type="button"
                    aria-label={`Reorder ${label}`}
                    aria-pressed={reorder.keyboardId === item.id}
                    disabled={!reorderable}
                    data-slot="experience-mobile-card-handle"
                    onKeyDown={(e) => reorder.onHandleKeyDown(item.id, e)}
                    className="absolute inset-0 z-10 cursor-grab rounded-lg outline-none focus-visible:ring-focus disabled:cursor-default"
                  />
                </div>
                <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
                  <Link
                    href={`/admin/experience/${item.id}`}
                    data-slot="experience-mobile-card-link"
                    className="truncate text-label-strong leading-[19px] text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {label}
                  </Link>
                  <span className="truncate text-caption leading-4 text-muted-foreground">
                    {item.company}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`More actions for ${item.role || "this role"}`}
                  data-slot="experience-mobile-card-more"
                  data-no-long-press
                  onClick={(event) => {
                    sheetOpener.current = event.currentTarget;
                    setSheetFor(item.id);
                  }}
                  className="relative z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none after:absolute after:-inset-0.5 hover:bg-surface-subtle focus-visible:ring-focus"
                >
                  <Icon name="more-horizontal" size={22} />
                </button>
              </div>
              <div
                data-slot="experience-mobile-card-bottom"
                className="flex items-center gap-space-2 pl-space-14"
              >
                <span className="min-w-px flex-1 text-caption leading-4 text-foreground">
                  <Period item={item} />
                </span>
                <StatusBadge status={item.status} />
              </div>
            </li>
          );
        })}
      </ul>

      {empty ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">{empty}</div>
      ) : null}

      {reorderable && items.length > 0 ? (
        <p
          data-slot="experience-mobile-hint"
          className="flex items-center gap-space-1-5 pl-space-1 text-caption leading-4 text-muted-foreground"
        >
          <Icon name="drag-drop-vertical" size={16} className="shrink-0" />
          Long-press a card to reorder
        </p>
      ) : null}

      <MobileActionsSheet
        role={sheetRole}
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
