// client: rows with checkboxes, row menus and reorder handles bound to the list's client state (PRJ-030..PRJ-034)
"use client";

import Link from "next/link";
import type { PointerEvent, KeyboardEvent, ReactNode } from "react";
import { Checkbox } from "@/shared/ui/checkbox";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { projectHost } from "../../lib/format";
import type { AdminProjectListItem } from "../../schemas/project";
import {
  ContinueLink,
  CoverThumb,
  HomepageBadge,
  ICON_BUTTON,
  MoveButtons,
  SelectBox,
  StackTags,
  WarningLine,
} from "./list-parts";

/** One row as the list computed it. */
export type ListRow = {
  item: AdminProjectListItem;
  name: string;
  selected: boolean;
  onHomepage: boolean;
  warning: string | null;
  thumbUrl: string | null;
  updated: string;
};

export type ReorderControls = {
  register: (id: string) => (el: HTMLElement | null) => void;
  movingId: string | null;
  keyboardId: string | null;
  onHandlePointerDown: (id: string, event: PointerEvent<HTMLElement>) => void;
  onHandleKeyDown: (id: string, event: KeyboardEvent<HTMLElement>) => void;
  move: (id: string, delta: -1 | 1) => void;
};

/**
 * The projects table `94:2184` (PRJ-030): head `94:2185` (select-all, Project, Tags, Status, Updated), rows `94:2196`
 * and the draft row `94:2334`. In reorder mode (OD-143) the checkbox column holds the drag handle and the actions
 * column the Move up / Move down buttons.
 */
export function ProjectTable({
  rows,
  allSelected,
  onSelectAll,
  onSelect,
  reorder,
  menu,
  empty,
}: {
  rows: ListRow[];
  /** Every shown row is selected (Figma `94:2185` draws the box unchecked while only some are). */
  allSelected: boolean;
  onSelectAll: (checked: boolean) => void;
  onSelect: (id: string, checked: boolean) => void;
  /** Present in reorder mode. */
  reorder: ReorderControls | null;
  menu: (row: ListRow) => ReactNode;
  empty: ReactNode;
}) {
  return (
    <div
      data-slot="project-table"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      {/* The table holds the head and the rows only; the empty state follows it in the card, never inside the
          table (a `table` may only own rowgroups and rows: axe aria-required-children). */}
      <div role="table" aria-label="Projects">
        <div role="rowgroup">
          {/* Table head 94:2185: `surface-subtle`, padding 10/16, gap 16, Label/Group uppercase. */}
          <div
            role="row"
            data-slot="project-table-head"
            className="flex items-center gap-space-4 border-b border-border bg-surface-subtle px-space-4 py-space-2-5 text-label-group text-foreground-secondary uppercase"
          >
            <span role="columnheader" className="flex w-[18px] shrink-0">
              {reorder ? (
                <span className="sr-only">Order</span>
              ) : (
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={onSelectAll}
                  label="Select all projects"
                  labelHidden
                  disabled={rows.length === 0}
                />
              )}
            </span>
            <span role="columnheader" className="min-w-px flex-1">
              Project
            </span>
            <span role="columnheader" className="h-4 w-[230px] shrink-0">
              Tags
            </span>
            <span role="columnheader" className="h-4 w-[110px] shrink-0">
              Status
            </span>
            <span role="columnheader" className="h-4 w-[100px] shrink-0">
              Updated
            </span>
            <span role="columnheader" className="h-4 w-[112px] shrink-0">
              <span className="sr-only">Actions</span>
            </span>
          </div>
        </div>
        <div role="rowgroup">
          {rows.map((row, index) => {
            const { item, name } = row;
            const host = projectHost(item.editing.liveUrl);
            return (
              <div
                key={item.id}
                role="row"
                ref={reorder?.register(item.id)}
                data-slot="project-row"
                data-selected={row.selected || undefined}
                data-moving={reorder?.movingId === item.id || undefined}
                className="group flex items-center gap-space-4 border-b border-border px-space-4 py-space-3 last:border-b-0 hover:bg-surface-subtle data-[moving]:bg-surface-subtle data-[selected]:bg-brand-subtle"
              >
                <div role="cell" className="flex w-[18px] shrink-0">
                  {reorder ? (
                    <button
                      type="button"
                      aria-label={`Reorder ${name}`}
                      aria-pressed={reorder.keyboardId === item.id}
                      data-slot="project-row-handle"
                      onPointerDown={(e) => reorder.onHandlePointerDown(item.id, e)}
                      onKeyDown={(e) => reorder.onHandleKeyDown(item.id, e)}
                      className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-muted-foreground outline-none group-hover:text-foreground focus-visible:ring-focus active:cursor-grabbing"
                    >
                      <Icon name="drag-drop-vertical" size={18} />
                    </button>
                  ) : (
                    <SelectBox
                      name={name}
                      checked={row.selected}
                      onChange={(checked) => onSelect(item.id, checked)}
                    />
                  )}
                </div>
                {/* Project 94:2198: thumbnail and the name stack, gap 14. */}
                <div
                  role="cell"
                  data-slot="project-row-project"
                  className="flex min-w-px flex-1 items-center gap-space-3-5"
                >
                  <CoverThumb url={row.thumbUrl} shape="row" />
                  <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
                    <span className="flex min-w-px items-center gap-space-2">
                      <span
                        data-slot="project-row-name"
                        className="truncate text-label-strong leading-[19px] text-foreground"
                      >
                        {name}
                      </span>
                      {row.onHomepage ? <HomepageBadge /> : null}
                    </span>
                    {row.warning ? (
                      <WarningLine text={row.warning} />
                    ) : host ? (
                      <span
                        data-slot="project-row-host"
                        className="truncate text-mono-small leading-4 text-muted-foreground"
                      >
                        {host}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div
                  role="cell"
                  data-slot="project-row-tags"
                  className="flex h-5 w-[230px] shrink-0 items-center gap-space-1 overflow-hidden"
                >
                  <StackTags stack={item.editing.stack} />
                </div>
                <div role="cell" className="flex h-[22px] w-[110px] shrink-0 items-start">
                  <StatusBadge status={item.status} />
                </div>
                <div
                  role="cell"
                  data-slot="project-row-updated"
                  className="h-5 w-[100px] shrink-0 text-caption leading-5 text-muted-foreground"
                >
                  {row.updated}
                </div>
                <div
                  role="cell"
                  data-slot="project-row-actions"
                  className="flex w-[112px] shrink-0 items-start justify-end gap-space-1"
                >
                  {reorder ? (
                    <MoveButtons
                      name={name}
                      index={index}
                      count={rows.length}
                      onMove={(delta) => reorder.move(item.id, delta)}
                    />
                  ) : row.warning ? (
                    <ContinueLink id={item.id} name={name} />
                  ) : (
                    <>
                      <Link
                        href={`/admin/projects/${item.id}`}
                        aria-label={`Edit ${name}`}
                        className={ICON_BUTTON}
                      >
                        <Icon name="pencil-edit-02" size={22} />
                      </Link>
                      {menu(row)}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {empty}
    </div>
  );
}
